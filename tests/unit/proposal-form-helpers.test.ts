import { describe, expect, it } from "vitest";

import {
  buildInitialMilestones,
  buildProposalPayload,
  calculateMilestonesTotal,
  countPopulatedMilestones,
  mergeMilestonesPreservingPaid,
  moveDraftItem,
  resolveProposalCurrency,
  serializeProposalDraft,
} from "@/lib/proposal-form-helpers";

describe("proposal form helpers", () => {
  it("moves draft items without mutating the source array and ignores out-of-bounds moves", () => {
    const original = ["a", "b", "c"];
    expect(moveDraftItem(original, 0, -1)).toBe(original);
    expect(moveDraftItem(original, 2, 1)).toBe(original);
    expect(moveDraftItem(original, 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveDraftItem(original, 0, 1)).toEqual(["b", "a", "c"]);
    expect(original).toEqual(["a", "b", "c"]);
  });

  it("computes milestone totals safely ignoring blank, negative, and non-numeric strings", () => {
    const rows = [
      { key: "1", title: "Deposit", amount: "4500.50", dueDate: "" },
      { key: "2", title: "Empty", amount: "   ", dueDate: "" },
      { key: "3", title: "Invalid", amount: "abc", dueDate: "" },
      { key: "4", title: "Negative", amount: "-500", dueDate: "" },
      { key: "5", title: "Final", amount: "3499.50", dueDate: "" },
    ];
    expect(calculateMilestonesTotal(rows)).toBe(8000);
    expect(countPopulatedMilestones(rows)).toBe(5);
    expect(
      countPopulatedMilestones([
        { key: "1", title: "   ", amount: " ", dueDate: "" },
        { key: "2", title: "Deposit", amount: "", dueDate: "" },
      ]),
    ).toBe(1);
  });

  it("builds a clean payload filtering blank rows while preserving IDs for reconciliation", () => {
    const payload = buildProposalPayload(
      {
        title: "Website Redesign",
        clientName: "Acme Co",
        clientEmail: "ops@acme.test",
        summary: "Summary",
        currency: "USD",
        deliverables: [
          { key: "d1", id: "id-1", title: "Home page", description: "" },
          { key: "d2", title: "   ", description: "" },
        ],
        outOfScope: [{ key: "o1", title: "", description: "   " }],
        milestones: [
          { key: "m1", id: "ms-1", title: "Deposit", amount: " 2500 ", dueDate: "2026-06-01" },
          { key: "m2", title: "", amount: "", dueDate: "" },
        ],
      },
      "sent",
    );

    expect(payload.status).toBe("sent");
    expect(payload.deliverables).toEqual([{ id: "id-1", title: "Home page", description: "" }]);
    expect(payload.outOfScope).toEqual([]);
    expect(payload.milestones).toEqual([
      { id: "ms-1", title: "Deposit", amount: "2500", dueDate: "2026-06-01" },
    ]);
  });

  it("preserves already-paid milestones when applying an AI draft or starter template", () => {
    const existing = [
      {
        key: "ms-paid",
        id: "uuid-paid",
        title: "Paid deposit",
        amount: "3000",
        dueDate: "2026-05-01",
        status: "paid" as const,
      },
      {
        key: "ms-pending",
        id: "uuid-pending",
        title: "Draft milestone",
        amount: "2000",
        dueDate: "",
        status: "pending" as const,
      },
    ];

    const merged = mergeMilestonesPreservingPaid(existing, [
      { title: "New phase 1", amount: 4000, dueDate: "2026-07-01" },
      { title: "New phase 2", amount: 3000, dueDate: null },
    ]);

    expect(merged).toHaveLength(3);
    expect(merged[0]).toMatchObject({ id: "uuid-paid", status: "paid", amount: "3000" });
    expect(merged[1]).toMatchObject({ title: "New phase 1", amount: "4000", dueDate: "2026-07-01" });
    expect(merged[2]).toMatchObject({ title: "New phase 2", amount: "3000", dueDate: "" });
  });

  it("starts new proposals with a single empty milestone row and detects dirty snapshot diffs", () => {
    const initialMs = buildInitialMilestones(undefined);
    expect(initialMs).toHaveLength(1);
    expect(initialMs[0]?.amount).toBe("");
    expect(resolveProposalCurrency(undefined, "EUR")).toBe("EUR");
    expect(resolveProposalCurrency(undefined, "INVALID")).toBe("USD");

    const base = {
      title: "Brand Refresh",
      clientName: "Northwind",
      clientEmail: "",
      summary: "Scope",
      currency: "USD" as const,
      deliverables: [{ key: "k1", title: "Logo", description: "" }],
      outOfScope: [],
      milestones: [{ key: "m1", title: "Deposit", amount: "1000", dueDate: "" }],
    };

    const snapA = serializeProposalDraft(base);
    // Changing only internal React row key does not mark form dirty
    const snapSameContent = serializeProposalDraft({
      ...base,
      deliverables: [{ key: "k-different", title: "Logo", description: "" }],
    });
    const snapChanged = serializeProposalDraft({ ...base, title: "Brand Refresh v2" });

    expect(snapA).toBe(snapSameContent);
    expect(snapA).not.toBe(snapChanged);
  });
});
