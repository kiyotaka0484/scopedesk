import { describe, expect, it } from "vitest";

import { formatCurrency, formatDate, formatDateTime, formatUtcTimestamp } from "@/lib/format";
import {
  approvedExtraDays,
  buildApprovedChangeOrderMilestone,
  contractTotal,
  deliverableProgress,
  formatChangeOrderMilestoneTitle,
  generatePublicSlug,
  isMoneyPlanBalanced,
  milestoneSum,
  paidAmount,
} from "@/lib/projects";
import { publicSlugSchema } from "@/lib/validations";

describe("money and project calculations", () => {
  it("sums base contract total with approved change orders only", () => {
    const total = contractTotal(12500, [
      { added_amount: 1850, status: "pending" },
      { added_amount: "1200.50", status: "approved" },
      { added_amount: 900, status: "rejected" },
      { added_amount: 300, status: "approved" },
    ]);
    expect(total).toBeCloseTo(14000.5, 2);
  });

  it("calculates approved extra days and paid milestone amounts", () => {
    expect(
      approvedExtraDays([
        { added_days: 4, status: "approved" },
        { added_days: 6, status: "pending" },
        { added_days: 3, status: "rejected" },
        { added_days: 2, status: "approved" },
      ]),
    ).toBe(6);

    expect(
      paidAmount([
        { amount: 5000, status: "paid" },
        { amount: 3750, status: "in_progress" },
        { amount: 3750, status: "pending" },
      ]),
    ).toBe(5000);
  });

  it("computes deliverable progress excluding out_of_scope items", () => {
    expect(
      deliverableProgress([
        { type: "deliverable", is_completed: true },
        { type: "deliverable", is_completed: false },
        { type: "deliverable", is_completed: true },
        { type: "out_of_scope", is_completed: false },
      ]),
    ).toEqual({ done: 2, total: 3, percent: 67 });

    expect(deliverableProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it("generates 128-bit unbiased public slugs with readable prefix, valid charset, and uniqueness", () => {
    const slugA = generatePublicSlug("Brand Identity Refresh!");
    const slugB = generatePublicSlug("Brand Identity Refresh!");
    expect(publicSlugSchema.safeParse(slugA).success).toBe(true);
    expect(publicSlugSchema.safeParse(slugB).success).toBe(true);
    expect(slugA).not.toBe(slugB);
    expect(slugA.startsWith("brand-identity-refresh-")).toBe(true);

    // Suffix is fixed-width 25-char lowercase base36 encoding a 128-bit CSPRNG integer (36^25 > 2^128)
    const suffixA = slugA.slice("brand-identity-refresh-".length);
    expect(suffixA).toMatch(/^[a-z0-9]{25}$/);
    expect(Math.log2(36) * suffixA.length).toBeGreaterThanOrEqual(128);

    // Fallback prefix when title has no ASCII letters/digits, and long titles stay within schema bounds
    const emptySlug = generatePublicSlug("!!!   ");
    expect(emptySlug).toMatch(/^proposal-[a-z0-9]{25}$/);
    expect(publicSlugSchema.safeParse(emptySlug).success).toBe(true);

    const longSlug = generatePublicSlug("A".repeat(200));
    expect(longSlug.length).toBeLessThanOrEqual(66);
    expect(publicSlugSchema.safeParse(longSlug).success).toBe(true);

    // Backwards compatibility: legacy 10-char suffix slugs remain valid
    expect(publicSlugSchema.safeParse("brand-refresh-k3j9x2mq1a").success).toBe(true);

    // Uniqueness across 1,000 generated slugs
    const generated = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      generated.add(generatePublicSlug("Website Redesign"));
    }
    expect(generated.size).toBe(1000);
  });

  it("formats currencies and UTC timestamps reliably", () => {
    expect(formatCurrency(4800, "USD")).toBe("$4,800.00");
    expect(formatCurrency(12500, "USD", { compact: true })).toBe("$12,500");
    expect(formatDate("2026-12-09")).toBe("Dec 9, 2026");
    expect(formatDateTime("2026-12-09T09:45:12.000Z")).toBe("Dec 9, 2026, 09:45 UTC");
    expect(formatDateTime(null)).toBe("—");
    expect(formatUtcTimestamp("2026-12-09T09:45:12.000Z")).toBe("2026-12-09 09:45:12 UTC");
    expect(formatUtcTimestamp(null)).toBe("—");
  });

  it("keeps sum(milestones) equal to base total + approved change orders when approving change orders", () => {
    const projectId = "11111111-1111-4111-8111-111111111111";
    const baseTotal = 12500;
    const baseMilestones = [
      { title: "Kickoff deposit", amount: 5000, status: "paid" as const, sort_order: 0 },
      { title: "Identity system", amount: 3750, status: "in_progress" as const, sort_order: 1 },
      { title: "Hand-off", amount: 3750, status: "pending" as const, sort_order: 2 },
    ];

    const changeOrders = [
      { title: "Seasonal packaging", added_amount: 1850, status: "approved" as const },
      { title: "Extra blog templates", added_amount: 900, status: "rejected" as const },
      { title: "Pending add-on", added_amount: 600, status: "pending" as const },
    ];

    // Before appending the approved CO milestone, the money plan is unbalanced
    expect(
      isMoneyPlanBalanced({
        baseAmount: baseTotal,
        milestones: baseMilestones,
        changeOrders,
      }),
    ).toBe(false);

    // Appending the matching pending milestone restores sum(milestones) == total + approved COs
    const coMilestone = buildApprovedChangeOrderMilestone({
      projectId,
      changeOrderTitle: "Seasonal packaging",
      addedAmount: 1850,
      existingMilestones: baseMilestones,
    });

    expect(coMilestone).toEqual({
      project_id: projectId,
      title: formatChangeOrderMilestoneTitle("Seasonal packaging"),
      amount: 1850,
      due_date: null,
      status: "pending",
      sort_order: 3,
    });
    expect(coMilestone.title).toBe("Change order: Seasonal packaging");

    const updatedMilestones = [...baseMilestones, coMilestone];
    expect(milestoneSum(updatedMilestones)).toBe(contractTotal(baseTotal, changeOrders));
    expect(milestoneSum(updatedMilestones)).toBe(14350);
    expect(
      isMoneyPlanBalanced({
        baseAmount: baseTotal,
        milestones: updatedMilestones,
        changeOrders,
      }),
    ).toBe(true);
  });
});
