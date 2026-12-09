import { describe, expect, it } from "vitest";

import { formatCurrency, formatUtcTimestamp } from "@/lib/format";
import {
  approvedExtraDays,
  contractTotal,
  deliverableProgress,
  generatePublicSlug,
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

  it("generates valid unguessable public slugs", () => {
    const slugA = generatePublicSlug("Brand Identity Refresh!");
    const slugB = generatePublicSlug("Brand Identity Refresh!");
    expect(publicSlugSchema.safeParse(slugA).success).toBe(true);
    expect(publicSlugSchema.safeParse(slugB).success).toBe(true);
    expect(slugA).not.toBe(slugB);
  });

  it("formats currencies and UTC timestamps reliably", () => {
    expect(formatCurrency(4800, "USD")).toBe("$4,800.00");
    expect(formatCurrency(12500, "USD", { compact: true })).toBe("$12,500");
    expect(formatUtcTimestamp("2026-12-09T09:45:12.000Z")).toBe("2026-12-09 09:45:12 UTC");
    expect(formatUtcTimestamp(null)).toBe("—");
  });
});
