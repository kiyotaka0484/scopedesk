import { formatCurrency, pluralize } from "@/lib/format";
import { roundCurrency } from "@/lib/projects";
import type { AuditEventType, MilestoneStatus, ProjectStatus } from "@/types/database";

export type StateRuleResult = { ok: true } | { ok: false; error: string };

export const UNSIGNED_DELIVERABLE_REASON =
  "Deliverables cannot be marked complete until the client signs the proposal.";

export const UNSIGNED_MILESTONE_PAID_REASON =
  "Milestones cannot be marked In progress or Paid while the proposal is unsigned (draft or sent).";

export const COMPLETED_PROJECT_READONLY_REASON =
  "Completed projects are read-only. Reopen the project to update deliverables or milestones.";

export const COMPLETED_CHANGE_ORDER_REASON =
  "This project is completed. Reopen the project to add new change orders.";

export const UNSIGNED_CHANGE_ORDER_REASON =
  "Change orders unlock after the client signs and locks the proposal.";

/** Deliverables may only be completed while the signed proposal is active (`approved`). */
export function canToggleDeliverable(projectStatus: ProjectStatus): StateRuleResult {
  if (projectStatus === "draft" || projectStatus === "sent") {
    return { ok: false, error: UNSIGNED_DELIVERABLE_REASON };
  }
  if (projectStatus === "completed") {
    return { ok: false, error: COMPLETED_PROJECT_READONLY_REASON };
  }
  return { ok: true };
}

/**
 * Milestones cannot be marked In progress or Paid while `draft` or `sent`.
 * Completed projects are read-only until reopened; `approved` projects allow
 * all milestone status transitions (`pending` / `in_progress` / `paid`).
 */
export function canSetMilestoneStatus(
  projectStatus: ProjectStatus,
  nextStatus: MilestoneStatus,
): StateRuleResult {
  if (projectStatus === "completed") {
    return { ok: false, error: COMPLETED_PROJECT_READONLY_REASON };
  }
  if (
    (nextStatus === "paid" || nextStatus === "in_progress") &&
    (projectStatus === "draft" || projectStatus === "sent")
  ) {
    return { ok: false, error: UNSIGNED_MILESTONE_PAID_REASON };
  }
  return { ok: true };
}

/** Returns the exact reason creating a new change order is disabled (or `{ ok: true }`). */
export function canCreateProjectChangeOrder(projectStatus: ProjectStatus): StateRuleResult {
  if (projectStatus === "approved") {
    return { ok: true };
  }
  if (projectStatus === "completed") {
    return { ok: false, error: COMPLETED_CHANGE_ORDER_REASON };
  }
  return { ok: false, error: UNSIGNED_CHANGE_ORDER_REASON };
}

export type ProjectCompletionEvaluation =
  | {
      canTransition: false;
      error: string;
    }
  | {
      canTransition: true;
      deliverablesDone: number;
      deliverablesTotal: number;
      incompleteDeliverables: number;
      paidTotal: number;
      contractTotal: number;
      unpaidAmount: number;
      unpaidMilestones: number;
      hasWarnings: boolean;
      needsOverride: boolean;
    };

export function evaluateProjectCompletion(input: {
  status: ProjectStatus;
  deliverablesDone: number;
  deliverablesTotal: number;
  paidTotal: number;
  contractTotal: number;
  unpaidMilestones?: number;
}): ProjectCompletionEvaluation {
  if (input.status !== "approved") {
    return {
      canTransition: false,
      error: "Only approved projects can be marked completed.",
    };
  }

  const incompleteDeliverables = Math.max(0, input.deliverablesTotal - input.deliverablesDone);
  const unpaidAmount = Math.max(0, roundCurrency(input.contractTotal - input.paidTotal));
  const unpaidMilestones = Math.max(0, input.unpaidMilestones ?? (unpaidAmount > 0 ? 1 : 0));
  const hasWarnings = incompleteDeliverables > 0 || unpaidAmount > 0 || unpaidMilestones > 0;

  return {
    canTransition: true,
    deliverablesDone: input.deliverablesDone,
    deliverablesTotal: input.deliverablesTotal,
    incompleteDeliverables,
    paidTotal: roundCurrency(input.paidTotal),
    contractTotal: roundCurrency(input.contractTotal),
    unpaidAmount,
    unpaidMilestones,
    hasWarnings,
    needsOverride: hasWarnings,
  };
}

export type AuditTimelineDisplay = {
  label: string;
  actorLabel: string | null;
  detailLines: string[];
  verificationNote: string | null;
};

const AUDIT_LABELS: Record<AuditEventType, string> = {
  sent: "Proposal sent to client",
  viewed: "Client portal viewed",
  approved: "Scope signed & locked",
  completed: "Project marked completed",
  project_reopened: "Project reopened",
  milestone_paid: "Milestone marked paid",
  milestone_status_changed: "Milestone status updated",
  change_requested: "Client requested additional work",
  change_quoted: "Change order quote published",
  change_approved: "Change order approved",
  change_rejected: "Change order declined",
};

const MILESTONE_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  paid: "Paid",
};

/**
 * Formats an audit event into human-readable labels for the agency dashboard
 * activity timeline without exposing raw UUIDs (event IDs belong exclusively in
 * the printable Signature Certificate).
 */
export function formatAuditEventForTimeline(event: {
  event_type: AuditEventType;
  actor_name: string | null;
  document_hash: string | null;
  metadata: unknown;
}): AuditTimelineDisplay {
  const meta =
    event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
      ? (event.metadata as Record<string, unknown>)
      : null;

  const detailLines: string[] = [];
  const coTitle = typeof meta?.title === "string" && meta.title.trim() ? meta.title.trim() : null;
  const currency =
    typeof meta?.currency === "string" && /^[A-Z]{3}$/.test(meta.currency) ? meta.currency : "USD";
  const addedAmount =
    typeof meta?.added_amount === "number" && Number.isFinite(meta.added_amount)
      ? meta.added_amount
      : null;
  const addedDays =
    typeof meta?.added_days === "number" && Number.isFinite(meta.added_days)
      ? meta.added_days
      : null;

  if (coTitle) {
    const parts: string[] = [
      meta?.source === "revision_resend"
        ? `Revised change order: ${coTitle}`
        : `Change order: ${coTitle}`,
    ];
    if (addedAmount !== null) {
      parts.push(`+${formatCurrency(addedAmount, currency)}`);
    }
    if (addedDays !== null && addedDays > 0) {
      parts.push(`+${pluralize(addedDays, "day")}`);
    }
    detailLines.push(parts.join(" · "));
  }

  if (event.event_type === "milestone_paid" || event.event_type === "milestone_status_changed") {
    const msTitle =
      typeof meta?.milestone_title === "string" && meta.milestone_title.trim()
        ? meta.milestone_title.trim()
        : null;
    const msAmount =
      typeof meta?.amount === "number" && Number.isFinite(meta.amount) ? meta.amount : null;
    const prevStatus = typeof meta?.previous_status === "string" ? meta.previous_status : null;
    const nextStatus = typeof meta?.status === "string" ? meta.status : null;

    const parts: string[] = [];
    if (msTitle) parts.push(msTitle);
    if (msAmount !== null) parts.push(formatCurrency(msAmount, currency));
    if (prevStatus && nextStatus && prevStatus !== nextStatus) {
      const fromLabel = MILESTONE_STATUS_LABELS[prevStatus] ?? prevStatus;
      const toLabel = MILESTONE_STATUS_LABELS[nextStatus] ?? nextStatus;
      parts.push(`${fromLabel} → ${toLabel}`);
    }
    if (parts.length > 0) detailLines.push(parts.join(" · "));
  }

  if (event.event_type === "project_reopened") {
    detailLines.push("Status changed from Completed back to Approved & Locked");
  }

  if (event.event_type === "sent" && typeof meta?.client_name === "string" && meta.client_name.trim()) {
    detailLines.push(`Sent to ${meta.client_name.trim()}`);
  }

  if (event.event_type === "completed") {
    const done = typeof meta?.deliverables_done === "number" ? meta.deliverables_done : null;
    const total = typeof meta?.deliverables_total === "number" ? meta.deliverables_total : null;
    if (done !== null && total !== null) {
      detailLines.push(`Deliverables completed: ${done}/${total}`);
    }
    if (meta?.completed_with_override === true) {
      detailLines.push("Completed with acknowledged open items");
    }
  }

  const verificationNote = event.document_hash
    ? "Signed record verified (see Signature Certificate for full hash & IDs)"
    : null;

  return {
    label: AUDIT_LABELS[event.event_type] ?? "Workspace activity",
    actorLabel: event.actor_name?.trim() ? `by ${event.actor_name.trim()}` : null,
    detailLines,
    verificationNote,
  };
}

/**
 * Maps PostgreSQL error codes returned when updating a milestone status to a
 * safe, specific user-facing message without leaking schema internals.
 */
export function mapMilestoneDbError(error: { code?: string | null }): string {
  if (error.code === "42501") {
    return "This milestone could not be updated because the proposal scope is locked.";
  }
  if (error.code === "23514") {
    return "That milestone status is not allowed for the current proposal state.";
  }
  if (error.code === "42703" || error.code === "42883") {
    return "Database trigger configuration is out of date. Please apply the latest schema.";
  }
  return "Could not update milestone status. Please refresh and try again.";
}

/**
 * Validates that a change order targeted for "Revise and re-send" exists, is in
 * `rejected` status, and does not already have an active (non-rejected) revision.
 */
export function validateChangeOrderRevisionTarget(
  orders: ReadonlyArray<{
    id: string;
    status: "pending" | "approved" | "rejected";
    supersedes_id?: string | null;
  }>,
  supersedesId: string,
): StateRuleResult {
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

  return { ok: true };
}
