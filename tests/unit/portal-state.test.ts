import { describe, expect, it } from "vitest";

import {
  applyChangeOrderDecision,
  applyProposalApproval,
  extractPortalApiError,
  formatSignatureEventLabel,
  prependClientChangeRequest,
} from "@/lib/portal-state";
import type { PublicProject } from "@/types/portal";

const BASE_PORTAL: PublicProject = {
  project: {
    id: "proj-1",
    public_slug: "brand-refresh-abc1234567",
    title: "Brand Identity Refresh",
    client_name: "Northwind Coffee Co.",
    summary: "Complete visual refresh",
    status: "sent",
    total_amount: 12500,
    currency: "USD",
    locked_at: null,
    approved_by_name: null,
    approved_at: null,
    signed_document_hash: null,
    created_at: "2026-12-01T10:00:00Z",
  },
  agency: {
    agency_name: "Northstar Studio",
    full_name: "Alex Rivera",
    brand_color: "#4f46e5",
  },
  scope_items: [],
  milestones: [
    {
      id: "ms-1",
      title: "Deposit",
      amount: 12500,
      due_date: "2026-12-15",
      status: "pending",
      sort_order: 0,
    },
  ],
  change_orders: [
    {
      id: "co-1",
      title: "Packaging label set",
      description: "Three label sizes",
      added_amount: 1850,
      added_days: 6,
      status: "pending",
      requested_by: "agency",
      requester_name: null,
      approved_by_name: null,
      approved_at: null,
      supersedes_id: null,
      created_at: "2026-12-02T10:00:00Z",
    },
  ],
  signature_events: [],
};

describe("portal state helpers", () => {
  it("extracts fieldErrors before generic error or fallback", () => {
    expect(
      extractPortalApiError(
        {
          ok: false,
          error: "Validation failed",
          fieldErrors: { signerName: ["Please type your full name."] },
        },
        "Fallback",
      ),
    ).toBe("Please type your full name.");

    expect(extractPortalApiError({ ok: false, error: "Already signed." }, "Fallback")).toBe(
      "Already signed.",
    );

    expect(extractPortalApiError({ ok: true }, "Fallback")).toBe("Fallback");
  });

  it("applies proposal approval and appends the audit signature event immutably", () => {
    const next = applyProposalApproval(
      BASE_PORTAL,
      {
        status: "approved",
        approved_by_name: "Maya Chen",
        approved_at: "2026-12-03T12:00:00Z",
        locked_at: "2026-12-03T12:00:00Z",
        signed_document_hash: "a".repeat(64),
      },
      {
        id: "ev-1",
        event_type: "approved",
        actor_name: "Maya Chen",
        document_hash: "a".repeat(64),
        created_at: "2026-12-03T12:00:00Z",
      },
    );

    expect(BASE_PORTAL.project.status).toBe("sent");
    expect(next.project.status).toBe("approved");
    expect(next.project.approved_by_name).toBe("Maya Chen");
    expect(next.project.signed_document_hash).toBe("a".repeat(64));
    expect(next.signature_events).toHaveLength(1);
  });

  it("applies change-order approval, appends the atomic milestone without duplicating, and prepends client requests", () => {
    const approvedCo = {
      ...BASE_PORTAL.change_orders[0],
      status: "approved" as const,
      approved_by_name: "Maya Chen",
      approved_at: "2026-12-04T12:00:00Z",
    };
    const coMilestone = {
      id: "ms-co-1",
      title: "Change order: Packaging label set",
      amount: 1850,
      due_date: null,
      status: "pending" as const,
      sort_order: 1,
    };

    const afterApprove = applyChangeOrderDecision(BASE_PORTAL, "co-1", approvedCo, coMilestone, {
      id: "ev-2",
      event_type: "change_approved",
      actor_name: "Maya Chen",
      document_hash: null,
      created_at: "2026-12-04T12:00:00Z",
    });

    expect(afterApprove.change_orders[0]?.status).toBe("approved");
    expect(afterApprove.milestones).toHaveLength(2);
    expect(afterApprove.signature_events).toHaveLength(1);

    // Re-applying with same milestone ID does not duplicate it
    const deduped = applyChangeOrderDecision(afterApprove, "co-1", approvedCo, coMilestone, null);
    expect(deduped.milestones).toHaveLength(2);

    const clientReq = {
      ...BASE_PORTAL.change_orders[0],
      id: "co-client-1",
      title: "Extra icons",
      requested_by: "client" as const,
      requester_name: "Maya Chen",
      added_amount: 0,
      added_days: 0,
    };
    const withReq = prependClientChangeRequest(afterApprove, clientReq);
    expect(withReq.change_orders[0]?.id).toBe("co-client-1");
    expect(withReq.change_orders).toHaveLength(2);
  });

  it("formats signature certificate event labels consistently", () => {
    expect(
      formatSignatureEventLabel({
        id: "1",
        event_type: "approved",
        actor_name: "Maya Chen",
        document_hash: null,
        created_at: "2026-12-01T00:00:00Z",
      }),
    ).toBe("Proposal signed — Maya Chen");

    expect(
      formatSignatureEventLabel({
        id: "2",
        event_type: "change_approved",
        actor_name: "Daniel Okafor",
        document_hash: null,
        created_at: "2026-12-01T00:00:00Z",
      }),
    ).toBe("Change order approved — Daniel Okafor");

    expect(
      formatSignatureEventLabel({
        id: "3",
        event_type: "change_rejected",
        actor_name: null,
        document_hash: null,
        created_at: "2026-12-01T00:00:00Z",
      }),
    ).toBe("Change order declined");
  });
});
