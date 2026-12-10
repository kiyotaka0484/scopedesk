import "server-only";

import { requireOwnedProject } from "@/lib/auth/require-owned-project";
import { canAddOrQuoteChangeOrder, FREE_MAX_CHANGE_ORDERS_PER_PROJECT } from "@/lib/plans";
import {
  canCreateProjectChangeOrder,
  COMPLETED_CHANGE_ORDER_REASON,
  validateChangeOrderRevisionTarget,
} from "@/lib/project-rules";
import { roundCurrency } from "@/lib/projects";
import {
  createChangeOrderSchema,
  fieldErrorsFrom,
  quoteChangeOrderSchema,
  reviseChangeOrderSchema,
  uuidSchema,
  type CreateChangeOrderInput,
  type QuoteChangeOrderInput,
  type ReviseChangeOrderInput,
} from "@/lib/validations";
import type { ProjectStatus } from "@/types/database";

import {
  invalidateWorkspace,
  recordDashboardAuditEvent,
  resolveAgencyActorName,
  type ActionResult,
} from "./shared";

type OwnedChangeOrderProject = {
  id: string;
  status: ProjectStatus;
  currency: string;
  public_slug: string;
};

export async function createChangeOrderImpl(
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

  const { projectId, title, description, addedAmount, addedDays } = parsed.data;

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<OwnedChangeOrderProject>(projectId, {
    select: "id, status, currency, public_slug",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project } = ownership;
  const coGate = canCreateProjectChangeOrder(project.status);
  if (!coGate.ok) return { ok: false, error: coGate.error };

  const [{ data: profile }, { data: existingOrders }] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("change_orders").select("id, status").eq("project_id", project.id),
  ]);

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

  // (c) Only after ownership verification and successful write, record audit event.
  await recordDashboardAuditEvent("[create-change-order:audit]", {
    projectId: project.id,
    eventType: "change_quoted",
    actorName: resolveAgencyActorName(profile),
    metadata: {
      change_order_id: createdOrder.id,
      title,
      added_amount: roundedAmount,
      added_days: addedDays,
      currency: project.currency,
      source: "agency_new",
    },
  });

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, id: createdOrder.id };
}

export async function quoteChangeOrderImpl(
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

  const { changeOrderId, projectId, addedAmount, addedDays } = parsed.data;

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<OwnedChangeOrderProject>(projectId, {
    select: "id, status, currency, public_slug",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project } = ownership;
  const coGate = canCreateProjectChangeOrder(project.status);
  if (!coGate.ok) return { ok: false, error: coGate.error };

  const [{ data: profile }, { data: existingOrders }] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("change_orders").select("id, status").eq("project_id", project.id),
  ]);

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
    .eq("project_id", project.id)
    .eq("status", "pending")
    .select("id, title")
    .maybeSingle();

  if (error || !quotedOrder) {
    console.error("[quote-change-order]", error);
    return { ok: false, error: error?.message || "Could not send quote to client." };
  }

  // (c) Only after ownership verification and successful write, record audit event.
  await recordDashboardAuditEvent("[quote-change-order:audit]", {
    projectId: project.id,
    eventType: "change_quoted",
    actorName: resolveAgencyActorName(profile),
    metadata: {
      change_order_id: quotedOrder.id,
      title: quotedOrder.title,
      added_amount: roundedAmount,
      added_days: addedDays,
      currency: project.currency,
      source: "client_request_quoted",
    },
  });

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true };
}

export async function reviseChangeOrderImpl(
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

  const { projectId, supersedesId, title, description, addedAmount, addedDays } = parsed.data;

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<OwnedChangeOrderProject>(projectId, {
    select: "id, status, currency, public_slug",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project } = ownership;
  const coGate = canCreateProjectChangeOrder(project.status);
  if (!coGate.ok) return { ok: false, error: coGate.error };

  const [{ data: profile }, { data: existingOrders }] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan_tier, agency_name, full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("change_orders")
      .select("id, status, supersedes_id")
      .eq("project_id", project.id),
  ]);

  const orders = existingOrders ?? [];
  const targetValidation = validateChangeOrderRevisionTarget(orders, supersedesId);
  if (!targetValidation.ok) {
    return { ok: false, error: targetValidation.error };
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

  // (c) Only after ownership verification and successful write, record audit event.
  await recordDashboardAuditEvent("[revise-change-order:audit]", {
    projectId: project.id,
    eventType: "change_quoted",
    actorName: resolveAgencyActorName(profile),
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

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true, id: createdOrder.id };
}

export async function deleteChangeOrderImpl(
  changeOrderId: string,
  projectId: string,
): Promise<ActionResult> {
  const parsedCo = uuidSchema.safeParse(changeOrderId);
  const parsedProj = uuidSchema.safeParse(projectId);
  if (!parsedCo.success || !parsedProj.success) {
    return { ok: false, error: "Invalid change order identifier." };
  }

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership first.
  const ownership = await requireOwnedProject<{
    id: string;
    status: ProjectStatus;
    public_slug: string;
  }>(parsedProj.data, { select: "id, status, public_slug" });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project } = ownership;

  if (project.status === "completed") {
    return { ok: false, error: COMPLETED_CHANGE_ORDER_REASON };
  }

  const { error } = await supabase
    .from("change_orders")
    .delete()
    .eq("id", parsedCo.data)
    .eq("project_id", project.id)
    .eq("status", "pending");

  if (error) {
    console.error("[delete-change-order]", error);
    return { ok: false, error: "Only pending change orders can be deleted." };
  }

  invalidateWorkspace(user.id, {
    projectId: project.id,
    publicSlug: project.public_slug,
  });
  return { ok: true };
}
