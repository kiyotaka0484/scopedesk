import { describe, expect, it } from "vitest";

import {
  canCreateProjectChangeOrder,
  canSetMilestoneStatus,
  canToggleDeliverable,
  evaluateProjectCompletion,
  formatAuditEventForTimeline,
  mapMilestoneDbError,
  validateChangeOrderRevisionTarget,
} from "@/lib/project-rules";
import type { AuditEventType } from "@/types/database";

const UUID_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe("project state rules", () => {
  it("blocks deliverable completion while unsigned or completed and allows on approved", () => {
    expect(canToggleDeliverable("draft").ok).toBe(false);
    expect(canToggleDeliverable("sent").ok).toBe(false);
    expect(canToggleDeliverable("approved")).toEqual({ ok: true });
    expect(canToggleDeliverable("completed").ok).toBe(false);
  });

  it("blocks In progress and Paid while unsigned, enforces completed read-only, and allows approved", () => {
    expect(canSetMilestoneStatus("draft", "paid").ok).toBe(false);
    expect(canSetMilestoneStatus("draft", "in_progress").ok).toBe(false);
    expect(canSetMilestoneStatus("draft", "pending")).toEqual({ ok: true });
    expect(canSetMilestoneStatus("sent", "paid").ok).toBe(false);
    expect(canSetMilestoneStatus("sent", "in_progress").ok).toBe(false);
    expect(canSetMilestoneStatus("sent", "pending")).toEqual({ ok: true });
    expect(canSetMilestoneStatus("approved", "pending")).toEqual({ ok: true });
    expect(canSetMilestoneStatus("approved", "in_progress")).toEqual({ ok: true });
    expect(canSetMilestoneStatus("approved", "paid")).toEqual({ ok: true });
    expect(canSetMilestoneStatus("completed", "paid").ok).toBe(false);
    expect(canSetMilestoneStatus("completed", "in_progress").ok).toBe(false);
  });

  it("returns distinct disabled explanations for unsigned vs completed change orders", () => {
    expect(canCreateProjectChangeOrder("approved")).toEqual({ ok: true });
    const draftRes = canCreateProjectChangeOrder("draft");
    expect(draftRes.ok).toBe(false);
    if (!draftRes.ok) expect(draftRes.error).toMatch(/signs/i);

    const completedRes = canCreateProjectChangeOrder("completed");
    expect(completedRes.ok).toBe(false);
    if (!completedRes.ok) expect(completedRes.error).toMatch(/reopen/i);
  });

  it("requires approved status and warns/requires override when marking incomplete or unpaid projects completed", () => {
    expect(
      evaluateProjectCompletion({
        status: "sent",
        deliverablesDone: 3,
        deliverablesTotal: 3,
        paidTotal: 10000,
        contractTotal: 10000,
        unpaidMilestones: 0,
      }),
    ).toMatchObject({ canTransition: false });

    const clean = evaluateProjectCompletion({
      status: "approved",
      deliverablesDone: 4,
      deliverablesTotal: 4,
      paidTotal: 12500,
      contractTotal: 12500,
      unpaidMilestones: 0,
    });
    expect(clean).toMatchObject({
      canTransition: true,
      incompleteDeliverables: 0,
      unpaidAmount: 0,
      hasWarnings: false,
      needsOverride: false,
    });

    const incomplete = evaluateProjectCompletion({
      status: "approved",
      deliverablesDone: 2,
      deliverablesTotal: 5,
      paidTotal: 5000,
      contractTotal: 12500,
      unpaidMilestones: 2,
    });
    expect(incomplete).toMatchObject({
      canTransition: true,
      incompleteDeliverables: 3,
      unpaidAmount: 7500,
      unpaidMilestones: 2,
      hasWarnings: true,
      needsOverride: true,
    });
  });

  it("formats all audit event types with human labels and never exposes raw UUIDs", () => {
    const types: AuditEventType[] = [
      "sent",
      "viewed",
      "approved",
      "completed",
      "project_reopened",
      "milestone_paid",
      "milestone_status_changed",
      "change_requested",
      "change_quoted",
      "change_approved",
      "change_rejected",
    ];

    for (const eventType of types) {
      const formatted = formatAuditEventForTimeline({
        event_type: eventType,
        actor_name: "Northstar Studio",
        document_hash: eventType === "approved" ? "a".repeat(64) : null,
        metadata: {
          change_order_id: "550e8400-e29b-41d4-a716-446655440000",
          title: "Seasonal packaging label set",
          added_amount: 1850,
          added_days: 6,
          currency: "USD",
          client_name: "Northwind Coffee Co.",
          deliverables_done: 5,
          deliverables_total: 5,
        },
      });

      const joined = [
        formatted.label,
        formatted.actorLabel ?? "",
        ...formatted.detailLines,
        formatted.verificationNote ?? "",
      ].join(" ");

      expect(formatted.label.length).toBeGreaterThan(3);
      expect(joined).not.toMatch(UUID_REGEX);
    }

    const quoted = formatAuditEventForTimeline({
      event_type: "change_quoted",
      actor_name: "Northstar Studio",
      document_hash: null,
      metadata: {
        title: "Add FAQ page",
        added_amount: 650,
        added_days: 2,
        currency: "USD",
      },
    });
    expect(quoted.label).toBe("Change order quote published");
    expect(quoted.detailLines[0]).toContain("Add FAQ page");
    expect(quoted.detailLines[0]).toContain("$650.00");
    expect(quoted.detailLines[0]).toContain("+2 days");

    const milestonePaid = formatAuditEventForTimeline({
      event_type: "milestone_paid",
      actor_name: "Northstar Studio",
      document_hash: null,
      metadata: {
        milestone_title: "Kickoff deposit (40%)",
        amount: 5000,
        currency: "USD",
        previous_status: "pending",
        status: "paid",
      },
    });
    expect(milestonePaid.label).toBe("Milestone marked paid");
    expect(milestonePaid.detailLines[0]).toContain("Kickoff deposit (40%)");
    expect(milestonePaid.detailLines[0]).toContain("$5,000.00");
    expect(milestonePaid.detailLines[0]).toContain("Pending → Paid");

    const reopened = formatAuditEventForTimeline({
      event_type: "project_reopened",
      actor_name: "Northstar Studio",
      document_hash: null,
      metadata: { previous_status: "completed", status: "approved" },
    });
    expect(reopened.label).toBe("Project reopened");
    expect(reopened.detailLines[0]).toMatch(/reopened|completed/i);
  });

  it("maps milestone PostgreSQL error codes to safe, specific user messages", () => {
    expect(mapMilestoneDbError({ code: "42501" })).toMatch(/locked/i);
    expect(mapMilestoneDbError({ code: "23514" })).toMatch(/not allowed/i);
    expect(mapMilestoneDbError({ code: "42703" })).toMatch(/schema/i);
    expect(mapMilestoneDbError({ code: "42883" })).toMatch(/schema/i);
    expect(mapMilestoneDbError({ code: "23505" })).toMatch(/refresh and try again/i);
    expect(mapMilestoneDbError({})).toMatch(/refresh and try again/i);
  });

  it("validates declined change order revision targets and blocks duplicate active revisions", () => {
    const orders = [
      { id: "co-rejected", status: "rejected" as const, supersedes_id: null },
      { id: "co-pending", status: "pending" as const, supersedes_id: null },
      { id: "co-rejected-superseded", status: "rejected" as const, supersedes_id: null },
      { id: "co-rev-active", status: "pending" as const, supersedes_id: "co-rejected-superseded" },
    ];

    expect(validateChangeOrderRevisionTarget(orders, "co-rejected")).toEqual({ ok: true });
    expect(validateChangeOrderRevisionTarget(orders, "missing").ok).toBe(false);
    expect(validateChangeOrderRevisionTarget(orders, "co-pending").ok).toBe(false);
    const dupRes = validateChangeOrderRevisionTarget(orders, "co-rejected-superseded");
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) expect(dupRes.error).toMatch(/already has an active revised quote/i);
  });
});
