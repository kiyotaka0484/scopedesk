import "server-only";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { requireOwnedProject } from "@/lib/auth/require-owned-project";
import { canCreateActiveProject, FREE_MAX_ACTIVE_PROJECTS } from "@/lib/plans";
import { evaluateProjectCompletion } from "@/lib/project-rules";
import {
  contractTotal,
  deliverableProgress,
  generatePublicSlug,
  paidAmount,
  roundCurrency,
} from "@/lib/projects";
import { reconcileMilestones, reconcileScopeItems } from "@/lib/proposal-reconcile";
import {
  indexedFieldErrorsFrom,
  proposalInputSchema,
  updateProjectStatusSchema,
  type ProposalInput,
} from "@/lib/validations";
import type {
  ChangeOrderStatus,
  MilestoneStatus,
  ProjectStatus,
  ScopeItemType,
} from "@/types/database";

import {
  dispatchSentNotificationAndAudit,
  invalidateWorkspace,
  recordDashboardAuditEvent,
  requireAuthUser,
  resolveAgencyActorName,
  type ActionResult,
  type SentDispatchInfo,
} from "./shared";

export async function createProjectImpl(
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
  if (!user) return { ok: false, status: 401, error: "You must be signed in." };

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
    scopeRows.length
      ? supabase.from("scope_items").insert(scopeRows)
      : Promise.resolve({ error: null }),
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
      agencyName: resolveAgencyActorName(profile),
      brandColor: profile?.brand_color,
    });
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, id: project.id, data: sentInfo };
}

export async function updateProjectImpl(
  projectId: string,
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

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<{
    id: string;
    status: ProjectStatus;
    locked_at: string | null;
    public_slug: string;
  }>(projectId, {
    select: "id, status, locked_at, public_slug",
    notFoundMessage: "Proposal not found.",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project: existing } = ownership;

  if (existing.locked_at !== null || existing.status === "approved" || existing.status === "completed") {
    return {
      ok: false,
      error: "This proposal is signed and locked. Use a change order to adjust scope or pricing.",
    };
  }

  const [
    { data: profile },
    { data: existingItems, error: itemsError },
    { data: existingMilestones, error: milestonesError },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("agency_name, full_name, brand_color")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("scope_items")
      .select("id, is_completed, type, created_at")
      .eq("project_id", existing.id),
    supabase
      .from("milestones")
      .select("id, title, amount, status, created_at")
      .eq("project_id", existing.id),
  ]);

  if (itemsError || milestonesError) {
    console.error("[update-project:load-children]", itemsError ?? milestonesError);
    return { ok: false, error: "Could not load existing deliverables or milestones." };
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

  // (c) Only after ownership verification and successful update, dispatch sent audit/email.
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
      agencyName: resolveAgencyActorName(profile),
      brandColor: profile?.brand_color,
    });
  }

  invalidateWorkspace(user.id, { projectId: existing.id, publicSlug: existing.public_slug });
  return { ok: true, id: existing.id, data: sentInfo };
}

export async function deleteProjectImpl(
  projectId: string,
  options?: { redirectToDashboard?: boolean },
): Promise<ActionResult> {
  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<{ id: string; public_slug: string }>(projectId, {
    select: "id, public_slug",
    notFoundMessage: "Proposal not found.",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project } = ownership;

  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", project.id)
    .eq("user_id", user.id);

  if (error) {
    console.error("[delete-project]", error);
    return { ok: false, error: "Could not delete proposal." };
  }

  updateTag(`workspace:${user.id}`);
  updateTag(`project:${project.id}`);
  updateTag(`portal:${project.public_slug}`);
  revalidatePath("/dashboard");

  if (options?.redirectToDashboard) {
    redirect("/dashboard");
  }

  return { ok: true };
}

type StatusProjectRow = {
  id: string;
  status: ProjectStatus;
  title: string;
  client_name: string;
  client_email: string | null;
  total_amount: number | string;
  currency: string;
  public_slug: string;
  scope_items: Array<{ type: ScopeItemType; is_completed: boolean }>;
  milestones: Array<{ amount: number; status: MilestoneStatus }>;
  change_orders: Array<{ added_amount: number | string; status: ChangeOrderStatus }>;
};

export async function updateProjectStatusImpl(input: {
  projectId: string;
  status: ProjectStatus;
  forceComplete?: boolean;
}): Promise<ActionResult<SentDispatchInfo>> {
  const parsed = updateProjectStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid status update." };

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<StatusProjectRow>(parsed.data.projectId, {
    select:
      "id, status, title, client_name, client_email, total_amount, currency, public_slug, scope_items(type, is_completed), milestones(amount, status), change_orders(added_amount, status)",
    notFoundMessage: "Proposal not found.",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project: currentProject } = ownership;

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
    .eq("id", currentProject.id)
    .eq("user_id", user.id)
    .select("id, public_slug")
    .maybeSingle();

  if (error || !project) {
    console.error("[update-project-status]", error);
    return { ok: false, error: error?.message || "Could not update project status." };
  }

  // (c) Only after ownership verification and successful update, write audit events.
  const agencyName = resolveAgencyActorName(profile);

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
    await recordDashboardAuditEvent("[update-project-status:audit-completed]", {
      projectId: project.id,
      eventType: "completed",
      actorName: agencyName,
      metadata: completionMeta ?? {},
    });
  } else if (currentProject.status === "completed" && parsed.data.status === "approved") {
    await recordDashboardAuditEvent("[update-project-status:audit-reopened]", {
      projectId: project.id,
      eventType: "project_reopened",
      actorName: agencyName,
      metadata: {
        previous_status: currentProject.status,
        status: parsed.data.status,
      },
    });
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, data: sentInfo };
}

type DuplicateSourceRow = {
  id: string;
  title: string;
  client_name: string;
  client_email: string | null;
  summary: string | null;
  currency: string;
  total_amount: number;
  scope_items: Array<{
    title: string;
    description: string | null;
    type: ScopeItemType;
    sort_order: number;
  }>;
  milestones: Array<{
    title: string;
    amount: number;
    due_date: string | null;
    sort_order: number;
  }>;
};

export async function duplicateProjectImpl(projectId: string): Promise<ActionResult> {
  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<DuplicateSourceRow>(projectId, {
    select:
      "id, title, client_name, client_email, summary, currency, total_amount, scope_items(title, description, type, sort_order), milestones(title, amount, due_date, sort_order)",
    notFoundMessage: "Proposal not found.",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project: source } = ownership;

  const [{ data: profile }, { count: activeCount }] = await Promise.all([
    supabase.from("profiles").select("plan_tier").eq("id", user.id).maybeSingle(),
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
    scopeRows.length
      ? supabase.from("scope_items").insert(scopeRows)
      : Promise.resolve({ error: null }),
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
