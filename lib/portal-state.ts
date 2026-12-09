import type { ApiResult, PortalSignatureEvent, PublicProject } from "@/types/portal";

export type ProposalApprovalData = {
  status: "approved";
  approved_by_name: string;
  approved_at: string;
  locked_at: string;
  signed_document_hash: string | null;
};

/**
 * Extracts the first field validation error or top-level error message from a
 * portal JSON response envelope.
 */
export function extractPortalApiError<T>(
  json: ApiResult<T>,
  fallbackMessage: string,
): string {
  if (!json.ok) {
    const fieldErr = Object.values(json.fieldErrors ?? {})[0]?.[0];
    return fieldErr || json.error || fallbackMessage;
  }
  return fallbackMessage;
}

export function applyProposalApproval(
  prev: PublicProject,
  approval: ProposalApprovalData,
  signatureEvent?: PortalSignatureEvent | null,
): PublicProject {
  return {
    ...prev,
    project: {
      ...prev.project,
      status: approval.status,
      approved_by_name: approval.approved_by_name,
      approved_at: approval.approved_at,
      locked_at: approval.locked_at,
      signed_document_hash: approval.signed_document_hash,
    },
    signature_events: signatureEvent
      ? [...(prev.signature_events ?? []), signatureEvent]
      : (prev.signature_events ?? []),
  };
}

export function applyChangeOrderDecision(
  prev: PublicProject,
  orderId: string,
  updatedOrder: PublicProject["change_orders"][number],
  createdMilestone?: PublicProject["milestones"][number] | null,
  signatureEvent?: PortalSignatureEvent | null,
): PublicProject {
  const nextMilestones =
    createdMilestone && !prev.milestones.some((m) => m.id === createdMilestone.id)
      ? [...prev.milestones, createdMilestone]
      : prev.milestones;

  return {
    ...prev,
    change_orders: prev.change_orders.map((co) => (co.id === orderId ? updatedOrder : co)),
    milestones: nextMilestones,
    signature_events: signatureEvent
      ? [...(prev.signature_events ?? []), signatureEvent]
      : (prev.signature_events ?? []),
  };
}

export function prependClientChangeRequest(
  prev: PublicProject,
  createdOrder: PublicProject["change_orders"][number],
): PublicProject {
  return {
    ...prev,
    change_orders: [createdOrder, ...prev.change_orders],
  };
}

export function formatSignatureEventLabel(event: PortalSignatureEvent): string {
  const base =
    event.event_type === "approved"
      ? "Proposal signed"
      : event.event_type === "change_approved"
        ? "Change order approved"
        : "Change order declined";
  return event.actor_name ? `${base} — ${event.actor_name}` : base;
}
