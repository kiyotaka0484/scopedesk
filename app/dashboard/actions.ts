"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { recordAuditEvent } from "@/lib/audit";
import { resetDemoWorkspace } from "@/lib/demo/seed";
import { sendProposalToClientEmail } from "@/lib/email/notifications";
import { isStripeConfigured } from "@/lib/env";
import {
  canAddOrQuoteChangeOrder,
  canCreateActiveProject,
  DEFAULT_BRAND_COLOR,
  FREE_MAX_ACTIVE_PROJECTS,
  FREE_MAX_CHANGE_ORDERS_PER_PROJECT,
  isProPlan,
} from "@/lib/plans";
import {
  canCreateProjectChangeOrder,
  canSetMilestoneStatus,
  canToggleDeliverable,
  COMPLETED_CHANGE_ORDER_REASON,
  evaluateProjectCompletion,
} from "@/lib/project-rules";
import {
  contractTotal,
  deliverableProgress,
  generatePublicSlug,
  paidAmount,
  roundCurrency,
} from "@/lib/projects";
import { reconcileMilestones, reconcileScopeItems } from "@/lib/proposal-reconcile";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  changePasswordSchema,
  createChangeOrderSchema,
  fieldErrorsFrom,
  indexedFieldErrorsFrom,
  profileSettingsSchema,
  proposalInputSchema,
  quoteChangeOrderSchema,
  reviseChangeOrderSchema,
  toggleDemoPlanSchema,
  toggleScopeItemSchema,
  updateMilestoneStatusSchema,
  updateProjectStatusSchema,
  uuidSchema,
  type ChangePasswordInput,
  type CreateChangeOrderInput,
  type FieldErrors,
  type ProfileSettingsInput,
  type ProposalInput,
  type QuoteChangeOrderInput,
  type ReviseChangeOrderInput,
} from "@/lib/validations";
import type { MilestoneStatus, PlanTier, ProjectStatus } from "@/types/database";

export type PlanLimitCode =
  | "PLAN_LIMIT_PROJECTS"
  | "PLAN_LIMIT_CHANGE_ORDERS"
  | "PLAN_LIMIT_BRANDING"
  | "FORBIDDEN";

export type ActionResult<T = undefined> = {
  ok: boolean;
  status?: number;
  error?: string;
  code?: PlanLimitCode;
  fieldErrors?: FieldErrors;
  id?: string;
  data?: T;
};

async function requireAuthUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

function invalidateWorkspace(
  userId: string,
  opts?: { projectId?: string; publicSlug?: string; includeLayout?: boolean },
) {
  updateTag(`workspace:${userId}`);
  if (opts?.projectId) updateTag(`project:${opts.projectId}`);
  if (opts?.publicSlug) updateTag(`portal:${opts.publicSlug}`);

  if (opts?.includeLayout) {
    revalidatePath("/dashboard", "layout");
  }
  revalidatePath("/dashboard");
  if (opts?.projectId) revalidatePath(`/dashboard/projects/${opts.projectId}`);
  if (opts?.publicSlug) revalidatePath(`/p/${opts.publicSlug}`);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function leaveDemoToSignupAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/signup");
}

export type SentDispatchInfo = {
  publicSlug: string;
  emailSent: boolean;
  emailReason?: string;
};

async function dispatchSentNotificationAndAudit(params: {
  projectId: string;
  title: string;
  clientName: string;
  clientEmail: string | null;
  totalAmount: number;
  currency: string;
  publicSlug: string;
  agencyName: string;
  brandColor?: string | null;
}): Promise<SentDispatchInfo> {
  try {
    const reqHeaders = await headers();
    const admin = createAdminClient();
    if (admin) {
      await recordAuditEvent(admin, {
        projectId: params.projectId,
        eventType: "sent",
        actorName: params.agencyName,
        ip: clientIp(reqHeaders),
        userAgent: reqHeaders.get("user-agent"),
        metadata: { client_name: params.clientName },
      });
    }
  } catch (err) {
    console.error("[dispatch-sent:audit]", err);
  }

  if (!params.clientEmail) {
    return {
      publicSlug: params.publicSlug,
      emailSent: false,
      emailReason: "missing_email",
    };
  }

  const emailRes = await sendProposalToClientEmail({
    to: params.clientEmail,
    clientName: params.clientName,
    agencyName: params.agencyName,
    brandColor: params.brandColor,
    projectTitle: params.title,
    totalAmount: params.totalAmount,
    currency: params.currency,
    publicSlug: params.publicSlug,
  });

  return {
    publicSlug: params.publicSlug,
    emailSent: emailRes.sent,
    emailReason: emailRes.sent ? undefined : emailRes.reason,
  };
}

export async function resetDemoWorkspaceAction(): Promise<ActionResult> {
  const { supabase, user } = await requireAuthUser();
  if (!user) {
    return { ok: false, status: 401, error: "You must be signed in." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_demo")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile?.is_demo) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden: demo reset is only available inside a demo sandbox.",
    };
  }

  const limit = await rateLimit(`demo-reset:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) {
    return {
      ok: false,
      status: 429,
      error: "Too many demo resets in a short time. Please wait a minute and try again.",
    };
  }

  const admin = createAdminClient();
  if (!admin) {
    return { ok: false, error: "Demo workspace reset is unavailable on this deployment." };
  }

  try {
    await resetDemoWorkspace(admin, user.id);
    invalidateWorkspace(user.id, { includeLayout: true });
    revalidatePath("/dashboard/billing");
    revalidatePath("/dashboard/settings");
    return { ok: true };
  } catch (err) {
    console.error("[demo-reset]", err);
    return { ok: false, error: "Could not reset the demo workspace." };
  }
}

export async function toggleScopeItemAction(formData: FormData): Promise<ActionResult> {
  const parsed = toggleScopeItemSchema.safeParse({
    itemId: formData.get("itemId"),
    projectId: formData.get("projectId"),
    completed: formData.get("completed"),
  });

  if (!parsed.success) {
    return { ok: false, error: "Invalid deliverable update." };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { itemId, projectId, completed } = parsed.data;

  const { data: project, error: projectLookupError } = await supabase
    .from("projects")
    .select("id, status, public_slug")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (projectLookupError || !project) {
    return { ok: false, error: "Project not found." };
  }

  const gate = canToggleDeliverable(project.status);
  if (!gate.ok) {
    return { ok: false, error: gate.error };
  }

  const { error } = await supabase
    .from("scope_items")
    .update({ is_completed: completed })
    .eq("id", itemId)
    .eq("project_id", projectId)
    .eq("type", "deliverable");

  if (error) {
    console.error("[toggle-scope-item]", error);
    return { ok: false, error: "Could not update deliverable status." };
  }

  invalidateWorkspace(user.id, { projectId, publicSlug: project.public_slug });
  return { ok: true };
}

export async function createProjectAction(
  input: ProposalInput,
): Promise<ActionResult<SentDispatchInfo>> {
  const parsed = proposalInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted proposal fields.",
      fieldErrors: indexedFieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const [{ data: profile }, { count: activeCount }] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name, brand_color")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .neq("status", "completed"),
  ]);

  if (!canCreateActiveProject(profile?.plan_tier, activeCount ?? 0)) {
    return {
      ok: false,
      code: "PLAN_LIMIT_PROJECTS",
      error: `Free plan is limited to ${FREE_MAX_ACTIVE_PROJECTS} active projects. Upgrade to Pro for unlimited projects.`,
    };
  }

  const data = parsed.data;
  const totalAmount = roundCurrency(
    data.milestones.reduce((sum, m) => sum + Number(m.amount), 0),
  );
  const slug = generatePublicSlug(data.title);

  const { data: project, error: projectError } = await supabase
    .from("projects")
    .insert({
      user_id: user.id,
      public_slug: slug,
      title: data.title,
      client_name: data.clientName,
      client_email: data.clientEmail,
      summary: data.summary,
      currency: data.currency,
      status: data.status,
      total_amount: totalAmount,
    })
    .select("id, public_slug")
    .single();

  if (projectError || !project) {
    console.error("[create-project]", projectError);
    return { ok: false, error: "Could not save proposal. Please try again." };
  }

  const scopeRows = [
    ...data.deliverables.map((item, idx) => ({
      project_id: project.id,
      title: item.title,
      description: item.description,
      type: "deliverable" as const,
      is_completed: false,
      sort_order: idx,
    })),
    ...data.outOfScope.map((item, idx) => ({
      project_id: project.id,
      title: item.title,
      description: item.description,
      type: "out_of_scope" as const,
      is_completed: false,
      sort_order: data.deliverables.length + idx,
    })),
  ];

  const milestoneRows = data.milestones.map((m, idx) => ({
    project_id: project.id,
    title: m.title,
    amount: roundCurrency(m.amount),
    due_date: m.dueDate,
    status: "pending" as const,
    sort_order: idx,
  }));

  const [scopeRes, milestoneRes] = await Promise.all([
    scopeRows.length ? supabase.from("scope_items").insert(scopeRows) : Promise.resolve({ error: null }),
    milestoneRows.length
      ? supabase.from("milestones").insert(milestoneRows)
      : Promise.resolve({ error: null }),
  ]);

  if (scopeRes.error || milestoneRes.error) {
    console.error("[create-project:children]", scopeRes.error ?? milestoneRes.error);
    await supabase.from("projects").delete().eq("id", project.id).eq("user_id", user.id);
    return { ok: false, error: "Could not save deliverables or milestones." };
  }

  let sentInfo: SentDispatchInfo | undefined;
  if (data.status === "sent") {
    sentInfo = await dispatchSentNotificationAndAudit({
      projectId: project.id,
      title: data.title,
      clientName: data.clientName,
      clientEmail: data.clientEmail,
      totalAmount,
      currency: data.currency,
      publicSlug: project.public_slug,
      agencyName: profile?.agency_name || profile?.full_name || "ScopeDesk Workspace",
      brandColor: profile?.brand_color,
    });
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, id: project.id, data: sentInfo };
}

export async function updateProjectAction(
  projectId: string,
  input: ProposalInput,
): Promise<ActionResult<SentDispatchInfo>> {
  const parsedId = uuidSchema.safeParse(projectId);
  if (!parsedId.success) return { ok: false, error: "Invalid project identifier." };

  const parsed = proposalInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted proposal fields.",
      fieldErrors: indexedFieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const [
    { data: existing, error: lookupError },
    { data: profile },
    { data: existingItems, error: itemsError },
    { data: existingMilestones, error: milestonesError },
  ] = await Promise.all([
    supabase
      .from("projects")
      .select("id, status, locked_at, public_slug")
      .eq("id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("agency_name, full_name, brand_color")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("scope_items")
      .select("id, is_completed, type, created_at")
      .eq("project_id", parsedId.data),
    supabase
      .from("milestones")
      .select("id, title, amount, status, created_at")
      .eq("project_id", parsedId.data),
  ]);

  if (lookupError || !existing) {
    return { ok: false, error: "Proposal not found." };
  }

  if (itemsError || milestonesError) {
    console.error("[update-project:load-children]", itemsError ?? milestonesError);
    return { ok: false, error: "Could not load existing deliverables or milestones." };
  }

  if (existing.locked_at !== null || existing.status === "approved" || existing.status === "completed") {
    return {
      ok: false,
      error: "This proposal is signed and locked. Use a change order to adjust scope or pricing.",
    };
  }

  const data = parsed.data;
  const scopePlan = reconcileScopeItems(
    existing.id,
    existingItems ?? [],
    data.deliverables,
    data.outOfScope,
  );
  const milestonePlan = reconcileMilestones(
    existing.id,
    existingMilestones ?? [],
    data.milestones,
  );

  if (!milestonePlan.ok) {
    return { ok: false, error: milestonePlan.error };
  }

  const totalAmount = roundCurrency(
    data.milestones.reduce((sum, m) => sum + Number(m.amount), 0),
  );

  const { error: updateError } = await supabase
    .from("projects")
    .update({
      title: data.title,
      client_name: data.clientName,
      client_email: data.clientEmail,
      summary: data.summary,
      currency: data.currency,
      status: data.status,
      total_amount: totalAmount,
    })
    .eq("id", existing.id)
    .eq("user_id", user.id);

  if (updateError) {
    console.error("[update-project]", updateError);
    return { ok: false, error: updateError.message || "Could not update proposal." };
  }

  // Delete only rows explicitly removed by the user, upsert existing rows by id
  // (preserving is_completed, milestone status, and created_at), and insert new rows.
  const childOps = await Promise.all([
    scopePlan.toDeleteIds.length
      ? supabase
          .from("scope_items")
          .delete()
          .eq("project_id", existing.id)
          .in("id", scopePlan.toDeleteIds)
      : Promise.resolve({ error: null }),
    milestonePlan.toDeleteIds.length
      ? supabase
          .from("milestones")
          .delete()
          .eq("project_id", existing.id)
          .in("id", milestonePlan.toDeleteIds)
      : Promise.resolve({ error: null }),
    scopePlan.toUpsert.length
      ? supabase.from("scope_items").upsert(scopePlan.toUpsert, { onConflict: "id" })
      : Promise.resolve({ error: null }),
    milestonePlan.toUpsert.length
      ? supabase.from("milestones").upsert(milestonePlan.toUpsert, { onConflict: "id" })
      : Promise.resolve({ error: null }),
    scopePlan.toInsert.length
      ? supabase.from("scope_items").insert(scopePlan.toInsert)
      : Promise.resolve({ error: null }),
    milestonePlan.toInsert.length
      ? supabase.from("milestones").insert(milestonePlan.toInsert)
      : Promise.resolve({ error: null }),
  ]);

  const failedChildOp = childOps.find((res) => res.error);
  if (failedChildOp?.error) {
    console.error("[update-project:reconcile-children]", failedChildOp.error);
    return { ok: false, error: "Could not save updated deliverables or milestones." };
  }

  let sentInfo: SentDispatchInfo | undefined;
  if (existing.status === "draft" && data.status === "sent") {
    sentInfo = await dispatchSentNotificationAndAudit({
      projectId: existing.id,
      title: data.title,
      clientName: data.clientName,
      clientEmail: data.clientEmail,
      totalAmount,
      currency: data.currency,
      publicSlug: existing.public_slug,
      agencyName: profile?.agency_name || profile?.full_name || "ScopeDesk Workspace",
      brandColor: profile?.brand_color,
    });
  }

  invalidateWorkspace(user.id, { projectId: existing.id, publicSlug: existing.public_slug });
  return { ok: true, id: existing.id, data: sentInfo };
}

export async function deleteProjectAction(
  projectId: string,
  options?: { redirectToDashboard?: boolean },
): Promise<ActionResult> {
  const parsedId = uuidSchema.safeParse(projectId);
  if (!parsedId.success) return { ok: false, error: "Invalid project identifier." };

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", parsedId.data)
    .eq("user_id", user.id);

  if (error) {
    console.error("[delete-project]", error);
    return { ok: false, error: "Could not delete proposal." };
  }

  updateTag(`workspace:${user.id}`);
  updateTag(`project:${parsedId.data}`);
  revalidatePath("/dashboard");

  if (options?.redirectToDashboard) {
    redirect("/dashboard");
  }

  return { ok: true };
}

export async function updateProjectStatusAction(input: {
  projectId: string;
  status: ProjectStatus;
  forceComplete?: boolean;
}): Promise<ActionResult<SentDispatchInfo>> {
  const parsed = updateProjectStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid status update." };

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const [{ data: profile }, { data: currentProject }, { count: activeCount }] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name, brand_color")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("projects")
      .select(
        "id, status, title, client_name, client_email, total_amount, currency, public_slug, scope_items(type, is_completed), milestones(amount, status), change_orders(added_amount, status)",
      )
      .eq("id", parsed.data.projectId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .neq("status", "completed"),
  ]);

  if (!currentProject) {
    return { ok: false, error: "Proposal not found." };
  }

  if (
    parsed.data.status !== "completed" &&
    currentProject.status === "completed" &&
    !canCreateActiveProject(profile?.plan_tier, activeCount ?? 0)
  ) {
    return {
      ok: false,
      code: "PLAN_LIMIT_PROJECTS",
      error: `Free plan allows up to ${FREE_MAX_ACTIVE_PROJECTS} active projects at a time. Upgrade to Pro to reopen this project.`,
    };
  }

  let completionMeta:
    | {
        deliverables_done: number;
        deliverables_total: number;
        paid_amount: number;
        contract_total: number;
        completed_with_override: boolean;
      }
    | undefined;

  if (parsed.data.status === "completed") {
    const progress = deliverableProgress(currentProject.scope_items ?? []);
    const milestones = currentProject.milestones ?? [];
    const total = contractTotal(currentProject.total_amount, currentProject.change_orders ?? []);
    const paid = paidAmount(milestones);
    const unpaidMilestones = milestones.filter((m) => m.status !== "paid").length;

    const evalRes = evaluateProjectCompletion({
      status: currentProject.status,
      deliverablesDone: progress.done,
      deliverablesTotal: progress.total,
      paidTotal: paid,
      contractTotal: total,
      unpaidMilestones,
    });

    if (!evalRes.canTransition) {
      return { ok: false, error: evalRes.error };
    }

    if (evalRes.needsOverride && !parsed.data.forceComplete) {
      return {
        ok: false,
        error:
          'This project still has incomplete deliverables or unpaid milestones. Check "Complete anyway" to confirm.',
      };
    }

    completionMeta = {
      deliverables_done: evalRes.deliverablesDone,
      deliverables_total: evalRes.deliverablesTotal,
      paid_amount: evalRes.paidTotal,
      contract_total: evalRes.contractTotal,
      completed_with_override: evalRes.hasWarnings && Boolean(parsed.data.forceComplete),
    };
  }

  const { data: project, error } = await supabase
    .from("projects")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.projectId)
    .eq("user_id", user.id)
    .select("id, public_slug")
    .maybeSingle();

  if (error || !project) {
    console.error("[update-project-status]", error);
    return { ok: false, error: error?.message || "Could not update project status." };
  }

  const agencyName = profile?.agency_name || profile?.full_name || "ScopeDesk Workspace";

  let sentInfo: SentDispatchInfo | undefined;
  if (currentProject.status === "draft" && parsed.data.status === "sent") {
    sentInfo = await dispatchSentNotificationAndAudit({
      projectId: project.id,
      title: currentProject.title,
      clientName: currentProject.client_name,
      clientEmail: currentProject.client_email,
      totalAmount: Number(currentProject.total_amount),
      currency: currentProject.currency,
      publicSlug: project.public_slug,
      agencyName,
      brandColor: profile?.brand_color,
    });
  }

  if (parsed.data.status === "completed") {
    try {
      const reqHeaders = await headers();
      const admin = createAdminClient();
      if (admin) {
        await recordAuditEvent(admin, {
          projectId: project.id,
          eventType: "completed",
          actorName: agencyName,
          ip: clientIp(reqHeaders),
          userAgent: reqHeaders.get("user-agent"),
          metadata: completionMeta ?? {},
        });
      }
    } catch (err) {
      console.error("[update-project-status:audit-completed]", err);
    }
  } else if (currentProject.status === "completed" && parsed.data.status === "approved") {
    try {
      const reqHeaders = await headers();
      const admin = createAdminClient();
      if (admin) {
        await recordAuditEvent(admin, {
          projectId: project.id,
          eventType: "project_reopened",
          actorName: agencyName,
          ip: clientIp(reqHeaders),
          userAgent: reqHeaders.get("user-agent"),
          metadata: {
            previous_status: currentProject.status,
            status: parsed.data.status,
          },
        });
      }
    } catch (err) {
      console.error("[update-project-status:audit-reopened]", err);
    }
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, data: sentInfo };
}

export async function duplicateProjectAction(projectId: string): Promise<ActionResult> {
  const parsedId = uuidSchema.safeParse(projectId);
  if (!parsedId.success) return { ok: false, error: "Invalid project identifier." };

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const [{ data: profile }, { count: activeCount }, { data: source, error: lookupError }] =
    await Promise.all([
      supabase.from("profiles").select("plan_tier").eq("id", user.id).maybeSingle(),
      supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .neq("status", "completed"),
      supabase
        .from("projects")
        .select(
          "id, title, client_name, client_email, summary, currency, total_amount, scope_items(title, description, type, sort_order), milestones(title, amount, due_date, sort_order)",
        )
        .eq("id", parsedId.data)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

  if (lookupError || !source) {
    return { ok: false, error: "Proposal not found." };
  }

  if (!canCreateActiveProject(profile?.plan_tier, activeCount ?? 0)) {
    return {
      ok: false,
      code: "PLAN_LIMIT_PROJECTS",
      error: `Free plan is limited to ${FREE_MAX_ACTIVE_PROJECTS} active projects. Upgrade to Pro to duplicate this proposal.`,
    };
  }

  const clonedId = randomUUID();
  const copyTitle = `${source.title} (Copy)`.slice(0, 200);
  const { error: insertError } = await supabase.from("projects").insert({
    id: clonedId,
    user_id: user.id,
    public_slug: generatePublicSlug(copyTitle),
    title: copyTitle,
    client_name: source.client_name,
    client_email: source.client_email,
    summary: source.summary,
    currency: source.currency,
    status: "draft",
    total_amount: source.total_amount,
  });

  if (insertError) {
    console.error("[duplicate-project]", insertError);
    return { ok: false, error: "Could not duplicate proposal." };
  }

  const scopeRows = [...source.scope_items]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item, idx) => ({
      project_id: clonedId,
      title: item.title,
      description: item.description,
      type: item.type,
      is_completed: false,
      sort_order: idx,
    }));

  const milestoneRows = [...source.milestones]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((m, idx) => ({
      project_id: clonedId,
      title: m.title,
      amount: m.amount,
      due_date: m.due_date,
      status: "pending" as const,
      sort_order: idx,
    }));

  const [scopeRes, milestoneRes] = await Promise.all([
    scopeRows.length ? supabase.from("scope_items").insert(scopeRows) : Promise.resolve({ error: null }),
    milestoneRows.length
      ? supabase.from("milestones").insert(milestoneRows)
      : Promise.resolve({ error: null }),
  ]);

  if (scopeRes.error || milestoneRes.error) {
    console.error("[duplicate-project:children]", scopeRes.error ?? milestoneRes.error);
    await supabase.from("projects").delete().eq("id", clonedId).eq("user_id", user.id);
    return { ok: false, error: "Could not duplicate proposal items." };
  }

  invalidateWorkspace(user.id, { projectId: clonedId });
  return { ok: true, id: clonedId };
}

export async function updateMilestoneStatusAction(input: {
  milestoneId: string;
  projectId: string;
  status: MilestoneStatus;
}): Promise<ActionResult> {
  const parsed = updateMilestoneStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid milestone status." };

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { milestoneId, projectId, status } = parsed.data;

  const { data: project, error: projectLookupError } = await supabase
    .from("projects")
    .select("id, status, currency, public_slug, milestones(id, title, amount, status)")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (projectLookupError || !project) {
    return { ok: false, error: "Project not found." };
  }

  const gate = canSetMilestoneStatus(project.status, status);
  if (!gate.ok) {
    return { ok: false, error: gate.error };
  }

  const projectMilestones = Array.isArray(project.milestones) ? project.milestones : [];
  const previousMilestone = projectMilestones.find((m) => m.id === milestoneId) ?? null;

  const { data: updated, error } = await supabase
    .from("milestones")
    .update({ status })
    .eq("id", milestoneId)
    .eq("project_id", projectId)
    .select("id, title, amount, status")
    .maybeSingle();

  if (error) {
    console.error("[update-milestone-status]", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
      projectId,
      milestoneId,
      status,
    });

    if (error.code === "42501") {
      return {
        ok: false,
        error: "This milestone could not be updated because the proposal scope is locked.",
      };
    }
    if (error.code === "23514") {
      return {
        ok: false,
        error: "That milestone status is not allowed for the current proposal state.",
      };
    }
    if (error.code === "42703" || error.code === "42883") {
      return {
        ok: false,
        error: "Database trigger configuration is out of date. Please apply the latest schema.",
      };
    }

    return { ok: false, error: "Could not update milestone status. Please refresh and try again." };
  }

  if (!updated) {
    return { ok: false, error: "Milestone not found on this project." };
  }

  if (!previousMilestone || previousMilestone.status !== status) {
    try {
      const admin = createAdminClient();
      if (admin) {
        const [reqHeaders, profileRes] = await Promise.all([
          headers(),
          admin
            .from("profiles")
            .select("agency_name, full_name")
            .eq("id", user.id)
            .maybeSingle(),
        ]);
        const actorName =
          profileRes.data?.agency_name || profileRes.data?.full_name || "ScopeDesk Workspace";

        await recordAuditEvent(admin, {
          projectId,
          eventType: status === "paid" ? "milestone_paid" : "milestone_status_changed",
          actorName,
          ip: clientIp(reqHeaders),
          userAgent: reqHeaders.get("user-agent"),
          metadata: {
            milestone_id: milestoneId,
            milestone_title: updated.title ?? previousMilestone?.title ?? "Milestone",
            amount: Number(updated.amount ?? previousMilestone?.amount ?? 0),
            currency: project.currency ?? "USD",
            previous_status: previousMilestone?.status ?? null,
            status,
          },
        });
      }
    } catch (err) {
      console.error("[update-milestone-status:audit]", err);
    }
  }

  invalidateWorkspace(user.id, { projectId, publicSlug: project.public_slug });
  return { ok: true };
}

export async function createChangeOrderAction(
  input: CreateChangeOrderInput,
): Promise<ActionResult> {
  const parsed = createChangeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please check the change order fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { projectId, title, description, addedAmount, addedDays } = parsed.data;

  const [{ data: project }, { data: profile }, { data: existingOrders }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, status, currency, public_slug")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("change_orders").select("id, status").eq("project_id", projectId),
  ]);

  if (!project) return { ok: false, error: "Project not found." };
  const coGate = canCreateProjectChangeOrder(project.status);
  if (!coGate.ok) {
    return {
      ok: false,
      error: coGate.error,
    };
  }

  if (!canAddOrQuoteChangeOrder(profile?.plan_tier, existingOrders ?? [])) {
    return {
      ok: false,
      code: "PLAN_LIMIT_CHANGE_ORDERS",
      error: `Free plan allows ${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} non-declined change order per project. Upgrade to Pro for unlimited change orders.`,
    };
  }

  const roundedAmount = roundCurrency(addedAmount);
  const { data: createdOrder, error } = await supabase
    .from("change_orders")
    .insert({
      project_id: project.id,
      title,
      description,
      added_amount: roundedAmount,
      added_days: addedDays,
      status: "pending",
      requested_by: "agency",
    })
    .select("id")
    .single();

  if (error || !createdOrder) {
    console.error("[create-change-order]", error);
    return { ok: false, error: error?.message || "Could not create change order." };
  }

  try {
    const reqHeaders = await headers();
    const admin = createAdminClient();
    if (admin) {
      await recordAuditEvent(admin, {
        projectId: project.id,
        eventType: "change_quoted",
        actorName: profile?.agency_name || profile?.full_name || "ScopeDesk Workspace",
        ip: clientIp(reqHeaders),
        userAgent: reqHeaders.get("user-agent"),
        metadata: {
          change_order_id: createdOrder.id,
          title,
          added_amount: roundedAmount,
          added_days: addedDays,
          currency: project.currency,
          source: "agency_new",
        },
      });
    }
  } catch (err) {
    console.error("[create-change-order:audit]", err);
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, id: createdOrder.id };
}

export async function quoteChangeOrderAction(
  input: QuoteChangeOrderInput,
): Promise<ActionResult> {
  const parsed = quoteChangeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Enter a valid quoted price and timeline.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { changeOrderId, projectId, addedAmount, addedDays } = parsed.data;
  const [{ data: project }, { data: profile }, { data: existingOrders }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, status, currency, public_slug")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("change_orders").select("id, status").eq("project_id", projectId),
  ]);

  if (!project) return { ok: false, error: "Project not found." };
  const coGate = canCreateProjectChangeOrder(project.status);
  if (!coGate.ok) {
    return {
      ok: false,
      error: coGate.error,
    };
  }

  if (
    !canAddOrQuoteChangeOrder(profile?.plan_tier, existingOrders ?? [], {
      excludeId: changeOrderId,
    })
  ) {
    return {
      ok: false,
      code: "PLAN_LIMIT_CHANGE_ORDERS",
      error: `Free plan allows ${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} non-declined change order per project. Upgrade to Pro to quote additional client requests.`,
    };
  }

  const roundedAmount = roundCurrency(addedAmount);
  const { data: quotedOrder, error } = await supabase
    .from("change_orders")
    .update({
      added_amount: roundedAmount,
      added_days: addedDays,
      requested_by: "agency",
    })
    .eq("id", changeOrderId)
    .eq("project_id", projectId)
    .eq("status", "pending")
    .select("id, title")
    .maybeSingle();

  if (error || !quotedOrder) {
    console.error("[quote-change-order]", error);
    return { ok: false, error: error?.message || "Could not send quote to client." };
  }

  try {
    const reqHeaders = await headers();
    const admin = createAdminClient();
    if (admin) {
      await recordAuditEvent(admin, {
        projectId: project.id,
        eventType: "change_quoted",
        actorName: profile?.agency_name || profile?.full_name || "ScopeDesk Workspace",
        ip: clientIp(reqHeaders),
        userAgent: reqHeaders.get("user-agent"),
        metadata: {
          change_order_id: quotedOrder.id,
          title: quotedOrder.title,
          added_amount: roundedAmount,
          added_days: addedDays,
          currency: project.currency,
          source: "client_request_quoted",
        },
      });
    }
  } catch (err) {
    console.error("[quote-change-order:audit]", err);
  }

  invalidateWorkspace(user.id, { projectId, publicSlug: project.public_slug });
  return { ok: true };
}

export async function reviseChangeOrderAction(
  input: ReviseChangeOrderInput,
): Promise<ActionResult> {
  const parsed = reviseChangeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please check the revised change order fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { projectId, supersedesId, title, description, addedAmount, addedDays } = parsed.data;

  const [{ data: project }, { data: profile }, { data: existingOrders }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, status, currency, public_slug")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("change_orders")
      .select("id, status, supersedes_id")
      .eq("project_id", projectId),
  ]);

  if (!project) return { ok: false, error: "Project not found." };
  const coGate = canCreateProjectChangeOrder(project.status);
  if (!coGate.ok) {
    return { ok: false, error: coGate.error };
  }

  const orders = existingOrders ?? [];
  const declined = orders.find((o) => o.id === supersedesId);
  if (!declined || declined.status !== "rejected") {
    return {
      ok: false,
      error: "Only declined change orders can be revised and re-sent.",
    };
  }

  const alreadySuperseded = orders.some(
    (o) => o.supersedes_id === supersedesId && o.status !== "rejected",
  );
  if (alreadySuperseded) {
    return {
      ok: false,
      error: "This declined change order already has an active revised quote.",
    };
  }

  // Declined orders do not count toward the Free limit, so revising a declined
  // order counts only once (the new pending revision).
  if (!canAddOrQuoteChangeOrder(profile?.plan_tier, orders)) {
    return {
      ok: false,
      code: "PLAN_LIMIT_CHANGE_ORDERS",
      error: `Free plan allows ${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} non-declined change order per project. Upgrade to Pro for unlimited change orders.`,
    };
  }

  const roundedAmount = roundCurrency(addedAmount);
  const { data: createdOrder, error } = await supabase
    .from("change_orders")
    .insert({
      project_id: project.id,
      supersedes_id: supersedesId,
      title,
      description,
      added_amount: roundedAmount,
      added_days: addedDays,
      status: "pending",
      requested_by: "agency",
    })
    .select("id")
    .single();

  if (error || !createdOrder) {
    console.error("[revise-change-order]", error);
    return { ok: false, error: error?.message || "Could not create revised change order." };
  }

  try {
    const reqHeaders = await headers();
    const admin = createAdminClient();
    if (admin) {
      await recordAuditEvent(admin, {
        projectId: project.id,
        eventType: "change_quoted",
        actorName: profile?.agency_name || profile?.full_name || "ScopeDesk Workspace",
        ip: clientIp(reqHeaders),
        userAgent: reqHeaders.get("user-agent"),
        metadata: {
          change_order_id: createdOrder.id,
          supersedes_id: supersedesId,
          title,
          added_amount: roundedAmount,
          added_days: addedDays,
          currency: project.currency,
          source: "revision_resend",
        },
      });
    }
  } catch (err) {
    console.error("[revise-change-order:audit]", err);
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, id: createdOrder.id };
}

export async function deleteChangeOrderAction(
  changeOrderId: string,
  projectId: string,
): Promise<ActionResult> {
  const parsedCo = uuidSchema.safeParse(changeOrderId);
  const parsedProj = uuidSchema.safeParse(projectId);
  if (!parsedCo.success || !parsedProj.success) {
    return { ok: false, error: "Invalid change order identifier." };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { data: project } = await supabase
    .from("projects")
    .select("id, status, public_slug")
    .eq("id", parsedProj.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!project) {
    return { ok: false, error: "Project not found." };
  }

  if (project.status === "completed") {
    return { ok: false, error: COMPLETED_CHANGE_ORDER_REASON };
  }

  const { error } = await supabase
    .from("change_orders")
    .delete()
    .eq("id", parsedCo.data)
    .eq("project_id", parsedProj.data)
    .eq("status", "pending");

  if (error) {
    console.error("[delete-change-order]", error);
    return { ok: false, error: "Only pending change orders can be deleted." };
  }

  invalidateWorkspace(user.id, {
    projectId: parsedProj.data,
    publicSlug: project.public_slug,
  });
  return { ok: true };
}

export async function updateProfileSettingsAction(
  input: ProfileSettingsInput,
): Promise<ActionResult> {
  const parsed = profileSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted settings.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { fullName, agencyName, currency, brandColor } = parsed.data;
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier, brand_color")
    .eq("id", user.id)
    .maybeSingle();

  const currentColor = (profile?.brand_color ?? DEFAULT_BRAND_COLOR).toLowerCase();
  if (
    !isProPlan(profile?.plan_tier) &&
    brandColor.toLowerCase() !== DEFAULT_BRAND_COLOR &&
    brandColor.toLowerCase() !== currentColor
  ) {
    return {
      ok: false,
      code: "PLAN_LIMIT_BRANDING",
      error: "Custom agency brand colors are a Pro feature. Upgrade to Pro to customize your portal accent color.",
    };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      agency_name: agencyName,
      currency,
      brand_color: brandColor,
    })
    .eq("id", user.id);

  if (error) {
    console.error("[update-profile-settings]", error);
    return { ok: false, error: "Could not save agency settings." };
  }

  invalidateWorkspace(user.id, { includeLayout: true });
  revalidatePath("/dashboard/settings");
  revalidatePath("/p", "layout");
  return { ok: true };
}

export async function toggleDemoPlanAction(input: {
  targetTier: PlanTier;
}): Promise<ActionResult> {
  if (isStripeConfigured()) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden (403): demo plan simulation is disabled when Stripe is configured.",
    };
  }

  const parsed = toggleDemoPlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400, error: "Invalid plan selection." };

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, status: 401, error: "You must be signed in." };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_demo")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile?.is_demo) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden (403): Demo plan simulation is only available in demo sandbox accounts.",
    };
  }

  const admin = createAdminClient();
  if (!admin) {
    return {
      ok: false,
      error: "Simulated plan upgrades are unavailable on this deployment.",
    };
  }

  const { data: updated, error } = await admin
    .from("profiles")
    .update({ plan_tier: parsed.data.targetTier })
    .eq("id", user.id)
    .eq("is_demo", true)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[toggle-demo-plan]", error);
    return { ok: false, error: "Could not update simulated plan tier." };
  }

  if (!updated) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden (403): Demo plan simulation is only available in demo sandbox accounts.",
    };
  }

  invalidateWorkspace(user.id, { includeLayout: true });
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/projects/new");
  return { ok: true };
}

export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<ActionResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted password fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user || !user.email) {
    return { ok: false, status: 401, error: "You must be signed in." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_demo")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.is_demo) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Temporary demo sandboxes do not have a password. Create your own account first.",
    };
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });
  if (verifyError) {
    return {
      ok: false,
      error: "Current password is incorrect.",
      fieldErrors: { currentPassword: ["Current password is incorrect."] },
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });
  if (updateError) {
    if (updateError.code === "weak_password") {
      return {
        ok: false,
        error: updateError.message,
        fieldErrors: { newPassword: [updateError.message] },
      };
    }
    console.error("[change-password]", updateError);
    return { ok: false, error: "Could not update your password right now." };
  }

  return { ok: true };
}
