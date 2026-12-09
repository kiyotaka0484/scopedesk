import { describe, expect, it } from "vitest";

import { reconcileMilestones, reconcileScopeItems } from "@/lib/proposal-reconcile";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

describe("proposal reconciliation (data-loss prevention)", () => {
  it("preserves paid and in_progress milestone statuses and created_at when editing a proposal", () => {
    const existing = [
      {
        id: "22222222-2222-4222-8222-222222222221",
        title: "Kickoff deposit",
        amount: 4000,
        status: "paid" as const,
        created_at: "2026-11-01T10:00:00.000Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Design handoff",
        amount: 3500,
        status: "in_progress" as const,
        created_at: "2026-11-01T10:01:00.000Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222223",
        title: "Old optional phase",
        amount: 1000,
        status: "pending" as const,
        created_at: "2026-11-01T10:02:00.000Z",
      },
    ];

    const result = reconcileMilestones(PROJECT_ID, existing, [
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Design handoff (revised)",
        amount: 3750,
        dueDate: "2026-12-20",
      },
      {
        id: "22222222-2222-4222-8222-222222222221",
        title: "Kickoff deposit (50%)",
        amount: 4000,
        dueDate: "2026-12-01",
      },
      {
        title: "Launch milestone",
        amount: 2250,
        dueDate: "2027-01-15",
      },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Existing milestones are upserted in place with their original status & created_at preserved
    expect(result.toUpsert).toEqual([
      {
        id: "22222222-2222-4222-8222-222222222222",
        project_id: PROJECT_ID,
        title: "Design handoff (revised)",
        amount: 3750,
        due_date: "2026-12-20",
        status: "in_progress",
        sort_order: 0,
        created_at: "2026-11-01T10:01:00.000Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222221",
        project_id: PROJECT_ID,
        title: "Kickoff deposit (50%)",
        amount: 4000,
        due_date: "2026-12-01",
        status: "paid",
        sort_order: 1,
        created_at: "2026-11-01T10:00:00.000Z",
      },
    ]);

    // Only the new milestone is inserted (starts pending)
    expect(result.toInsert).toEqual([
      {
        project_id: PROJECT_ID,
        title: "Launch milestone",
        amount: 2250,
        due_date: "2027-01-15",
        status: "pending",
        sort_order: 2,
      },
    ]);

    // Only the explicitly removed unpaid milestone is deleted
    expect(result.toDeleteIds).toEqual(["22222222-2222-4222-8222-222222222223"]);
  });

  it("blocks removing any milestone that is already paid", () => {
    const existing = [
      {
        id: "22222222-2222-4222-8222-222222222221",
        title: "Kickoff deposit",
        amount: 5000,
        status: "paid" as const,
        created_at: "2026-11-01T10:00:00.000Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Final delivery",
        amount: 5000,
        status: "pending" as const,
        created_at: "2026-11-01T10:01:00.000Z",
      },
    ];

    const result = reconcileMilestones(PROJECT_ID, existing, [
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Final delivery",
        amount: 5000,
        dueDate: null,
      },
    ]);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/paid/i);
    expect(result.error).toContain("Kickoff deposit");
    expect(result.blockedPaidMilestones).toHaveLength(1);
  });

  it("upserts scope items by id preserving is_completed and created_at, and ignores forged ids", () => {
    const existing = [
      {
        id: "33333333-3333-4333-8333-333333333331",
        is_completed: true,
        type: "deliverable" as const,
        created_at: "2026-11-01T09:00:00.000Z",
      },
      {
        id: "33333333-3333-4333-8333-333333333332",
        is_completed: false,
        type: "deliverable" as const,
        created_at: "2026-11-01T09:01:00.000Z",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        is_completed: false,
        type: "out_of_scope" as const,
        created_at: "2026-11-01T09:02:00.000Z",
      },
    ];

    const plan = reconcileScopeItems(
      PROJECT_ID,
      existing,
      [
        {
          id: "33333333-3333-4333-8333-333333333331",
          title: "Discovery workshop (updated)",
          description: "Updated note",
        },
        {
          id: "99999999-9999-4999-8999-999999999999", // Forged / foreign project id -> treated as insert
          title: "New SEO audit",
          description: null,
        },
      ],
      [
        {
          id: "33333333-3333-4333-8333-333333333333",
          title: "Paid ads management",
          description: null,
        },
      ],
    );

    expect(plan.toUpsert).toEqual([
      {
        id: "33333333-3333-4333-8333-333333333331",
        project_id: PROJECT_ID,
        title: "Discovery workshop (updated)",
        description: "Updated note",
        type: "deliverable",
        is_completed: true,
        sort_order: 0,
        created_at: "2026-11-01T09:00:00.000Z",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        project_id: PROJECT_ID,
        title: "Paid ads management",
        description: null,
        type: "out_of_scope",
        is_completed: false,
        sort_order: 2,
        created_at: "2026-11-01T09:02:00.000Z",
      },
    ]);

    expect(plan.toInsert).toEqual([
      {
        project_id: PROJECT_ID,
        title: "New SEO audit",
        description: null,
        type: "deliverable",
        is_completed: false,
        sort_order: 1,
      },
    ]);

    expect(plan.toDeleteIds).toEqual(["33333333-3333-4333-8333-333333333332"]);
  });
});
