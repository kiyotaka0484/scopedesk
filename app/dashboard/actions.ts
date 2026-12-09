"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { recordAuditEvent } from "@/lib/audit";
import { resetDemoWorkspace } from "@/lib/demo/seed";
import { sendProposalToClientEmail } from "@/lib/email/notifications";
import { isStripeConfigured } from "@/lib/env";
import {
  canCreateActiveProject,
  canCreateChangeOrder,
  DEFAULT_BRAND_COLOR,
  FREE_MAX_ACTIVE_PROJECTS,
  FREE_MAX_CHANGE_ORDERS_PER_PROJECT,
  isProPlan,
} from "@/lib/plans";
import { generatePublicSlug } from "@/lib/projects";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  createChangeOrderSchema,
  fieldErrorsFrom,
  profileSettingsSchema,
  proposalInputSchema,
  quoteChangeOrderSchema,
  toggleDemoPlanSchema,
  toggleScopeItemSchema,
  updateMilestoneStatusSchema,
  updateProjectStatusSchema,
  uuidSchema,
  type CreateChangeOrderInput,
  type FieldErrors,
  type ProfileSettingsInput,
  type ProposalInput,
  type QuoteChangeOrderInput,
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

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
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
    return { ok: false, error: "Server service role key is not configured." };
  }

  try {
    await resetDemoWorkspace(admin, user.id);
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard");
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

  revalidatePath(`/dashboard/projects/${projectId}`);
  revalidatePath("/dashboard");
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
      fieldErrors: fieldErrorsFrom(parsed.error),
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

  revalidatePath("/dashboard");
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
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const [{ data: existing, error: lookupError }, { data: profile }] = await Promise.all([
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
  ]);

  if (lookupError || !existing) {
    return { ok: false, error: "Proposal not found." };
  }

  if (existing.locked_at !== null || existing.status === "approved" || existing.status === "completed") {
    return {
      ok: false,
      error: "This proposal is signed and locked. Use a change order to adjust scope or pricing.",
    };
  }

  const data = parsed.data;
  const totalAmount = roundCurrency(
    data.milestones.reduce((sum, m) => sum + Number(m.amount), 0),
  );

  const { data: existingItems } = await supabase
    .from("scope_items")
    .select("id, is_completed")
    .eq("project_id", existing.id);

  const completedById = new Map((existingItems ?? []).map((item) => [item.id, item.is_completed]));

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

  const [delScope, delMilestones] = await Promise.all([
    supabase.from("scope_items").delete().eq("project_id", existing.id),
    supabase.from("milestones").delete().eq("project_id", existing.id),
  ]);

  if (delScope.error || delMilestones.error) {
    console.error("[update-project:delete-children]", delScope.error ?? delMilestones.error);
    return { ok: false, error: "Could not replace scope items." };
  }

  const scopeRows = [
    ...data.deliverables.map((item, idx) => ({
      project_id: existing.id,
      title: item.title,
      description: item.description,
      type: "deliverable" as const,
      is_completed: item.id ? Boolean(completedById.get(item.id)) : false,
      sort_order: idx,
    })),
    ...data.outOfScope.map((item, idx) => ({
      project_id: existing.id,
      title: item.title,
      description: item.description,
      type: "out_of_scope" as const,
      is_completed: false,
      sort_order: data.deliverables.length + idx,
    })),
  ];

  const milestoneRows = data.milestones.map((m, idx) => ({
    project_id: existing.id,
    title: m.title,
    amount: roundCurrency(m.amount),
    due_date: m.dueDate,
    status: "pending" as const,
    sort_order: idx,
  }));

  const [insScope, insMilestones] = await Promise.all([
    scopeRows.length ? supabase.from("scope_items").insert(scopeRows) : Promise.resolve({ error: null }),
    milestoneRows.length
      ? supabase.from("milestones").insert(milestoneRows)
      : Promise.resolve({ error: null }),
  ]);

  if (insScope.error || insMilestones.error) {
    console.error("[update-project:insert-children]", insScope.error ?? insMilestones.error);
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

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${existing.id}`);
  revalidatePath(`/p/${existing.public_slug}`);
  return { ok: true, id: existing.id, data: sentInfo };
}

export async function deleteProjectAction(projectId: string): Promise<ActionResult> {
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

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateProjectStatusAction(input: {
  projectId: string;
  status: ProjectStatus;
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
      .select("id, status, title, client_name, client_email, total_amount, currency, public_slug")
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
      agencyName: profile?.agency_name || profile?.full_name || "ScopeDesk Workspace",
      brandColor: profile?.brand_color,
    });
  }

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${project.id}`);
  revalidatePath(`/p/${project.public_slug}`);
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
        .select("*, scope_items(*), milestones(*)")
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

  const copyTitle = `${source.title} (Copy)`.slice(0, 200);
  const { data: cloned, error: insertError } = await supabase
    .from("projects")
    .insert({
      user_id: user.id,
      public_slug: generatePublicSlug(copyTitle),
      title: copyTitle,
      client_name: source.client_name,
      client_email: source.client_email,
      summary: source.summary,
      currency: source.currency,
      status: "draft",
      total_amount: source.total_amount,
    })
    .select("id")
    .single();

  if (insertError || !cloned) {
    console.error("[duplicate-project]", insertError);
    return { ok: false, error: "Could not duplicate proposal." };
  }

  const scopeRows = [...source.scope_items]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item, idx) => ({
      project_id: cloned.id,
      title: item.title,
      description: item.description,
      type: item.type,
      is_completed: false,
      sort_order: idx,
    }));

  const milestoneRows = [...source.milestones]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((m, idx) => ({
      project_id: cloned.id,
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
    await supabase.from("projects").delete().eq("id", cloned.id).eq("user_id", user.id);
    return { ok: false, error: "Could not duplicate proposal items." };
  }

  revalidatePath("/dashboard");
  return { ok: true, id: cloned.id };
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
  const { error } = await supabase
    .from("milestones")
    .update({ status })
    .eq("id", milestoneId)
    .eq("project_id", projectId);

  if (error) {
    console.error("[update-milestone-status]", error);
    return { ok: false, error: "Could not update milestone status." };
  }

  const { data: project } = await supabase
    .from("projects")
    .select("public_slug")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${projectId}`);
  if (project?.public_slug) revalidatePath(`/p/${project.public_slug}`);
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

  const [{ data: project }, { data: profile }, { count: existingCoCount }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, status, public_slug")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("profiles").select("plan_tier").eq("id", user.id).maybeSingle(),
    supabase
      .from("change_orders")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId),
  ]);

  if (!project) return { ok: false, error: "Project not found." };
  if (project.status !== "approved") {
    return {
      ok: false,
      error: "Change orders can only be added once the client has signed and locked the project.",
    };
  }

  if (!canCreateChangeOrder(profile?.plan_tier, existingCoCount ?? 0)) {
    return {
      ok: false,
      code: "PLAN_LIMIT_CHANGE_ORDERS",
      error: `Free plan includes ${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} change order per project. Upgrade to Pro for unlimited change orders.`,
    };
  }

  const { error } = await supabase.from("change_orders").insert({
    project_id: project.id,
    title,
    description,
    added_amount: roundCurrency(addedAmount),
    added_days: addedDays,
    status: "pending",
    requested_by: "agency",
  });

  if (error) {
    console.error("[create-change-order]", error);
    return { ok: false, error: error.message || "Could not create change order." };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${project.id}`);
  revalidatePath(`/p/${project.public_slug}`);
  return { ok: true };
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
  const { error } = await supabase
    .from("change_orders")
    .update({
      added_amount: roundCurrency(addedAmount),
      added_days: addedDays,
      requested_by: "agency",
    })
    .eq("id", changeOrderId)
    .eq("project_id", projectId)
    .eq("status", "pending");

  if (error) {
    console.error("[quote-change-order]", error);
    return { ok: false, error: error.message || "Could not send quote to client." };
  }

  const { data: project } = await supabase
    .from("projects")
    .select("public_slug")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${projectId}`);
  if (project?.public_slug) revalidatePath(`/p/${project.public_slug}`);
  return { ok: true };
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

  const { data: project } = await supabase
    .from("projects")
    .select("public_slug")
    .eq("id", parsedProj.data)
    .eq("user_id", user.id)
    .maybeSingle();

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${parsedProj.data}`);
  if (project?.public_slug) revalidatePath(`/p/${project.public_slug}`);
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

  revalidatePath("/dashboard", "layout");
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
      error: "SUPABASE_SERVICE_ROLE_KEY is required on the server to simulate plan upgrades.",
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

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/projects/new");
  return { ok: true };
}
