import { describe, expect, it } from "vitest";

import {
  canAddOrQuoteChangeOrder,
  canCreateActiveProject,
  canCreateChangeOrder,
  canUseBrandColor,
  countCountedChangeOrders,
  DEFAULT_BRAND_COLOR,
  FREE_MAX_ACTIVE_PROJECTS,
  FREE_MAX_CHANGE_ORDERS_PER_PROJECT,
  FREE_PLAN_FEATURES,
  isProPlan,
  PRO_ANNUAL_MONTHLY_PRICE_USD,
  PRO_ANNUAL_TOTAL_CENTS,
  PRO_MONTHLY_PRICE_CENTS,
  PRO_MONTHLY_PRICE_USD,
  PRO_PLAN_FEATURES,
} from "@/lib/plans";
import { STARTER_TEMPLATES } from "@/lib/starter-templates";

describe("plans", () => {
  it("recognizes pro vs free/nullish tiers", () => {
    expect(isProPlan("pro")).toBe(true);
    expect(isProPlan("free")).toBe(false);
    expect(isProPlan(null)).toBe(false);
    expect(isProPlan(undefined)).toBe(false);
  });

  it("enforces Free active project limit and allows unlimited on Pro", () => {
    expect(canCreateActiveProject("free", 0)).toBe(true);
    expect(canCreateActiveProject("free", FREE_MAX_ACTIVE_PROJECTS - 1)).toBe(true);
    expect(canCreateActiveProject("free", FREE_MAX_ACTIVE_PROJECTS)).toBe(false);
    expect(canCreateActiveProject("free", 10)).toBe(false);
    expect(canCreateActiveProject(null, FREE_MAX_ACTIVE_PROJECTS)).toBe(false);

    expect(canCreateActiveProject("pro", 0)).toBe(true);
    expect(canCreateActiveProject("pro", 500)).toBe(true);
  });

  it("enforces Free change-order limit and allows unlimited on Pro", () => {
    expect(canCreateChangeOrder("free", 0)).toBe(true);
    expect(canCreateChangeOrder("free", FREE_MAX_CHANGE_ORDERS_PER_PROJECT)).toBe(false);
    expect(canCreateChangeOrder(undefined, 1)).toBe(false);

    expect(canCreateChangeOrder("pro", 0)).toBe(true);
    expect(canCreateChangeOrder("pro", 42)).toBe(true);
  });

  it("counts all non-rejected change orders regardless of source and excludes declined orders", () => {
    const orders = [
      { id: "co-1", status: "rejected" as const },
      { id: "co-2", status: "pending" as const },
    ];
    expect(countCountedChangeOrders(orders)).toBe(1);
    expect(canAddOrQuoteChangeOrder("free", orders)).toBe(false);
    // Quoting co-2 itself excludes co-2 -> 0 other non-rejected orders -> allowed on Free
    expect(canAddOrQuoteChangeOrder("free", orders, { excludeId: "co-2" })).toBe(true);

    // Second non-rejected order (e.g. client request alongside an existing agency CO) blocks Free quoting
    const withSecondRequest = [
      { id: "co-1", status: "approved" as const },
      { id: "co-2", status: "pending" as const },
    ];
    expect(countCountedChangeOrders(withSecondRequest)).toBe(2);
    expect(canAddOrQuoteChangeOrder("free", withSecondRequest, { excludeId: "co-2" })).toBe(false);
    expect(canAddOrQuoteChangeOrder("pro", withSecondRequest, { excludeId: "co-2" })).toBe(true);

    // Declined order only: revising & re-sending counts once (allowed on Free)
    const declinedOnly = [{ id: "co-declined", status: "rejected" as const }];
    expect(countCountedChangeOrders(declinedOnly)).toBe(0);
    expect(canAddOrQuoteChangeOrder("free", declinedOnly)).toBe(true);
  });

  it("keeps pricing and default branding constants consistent", () => {
    expect(PRO_MONTHLY_PRICE_CENTS).toBe(PRO_MONTHLY_PRICE_USD * 100);
    expect(PRO_ANNUAL_TOTAL_CENTS).toBe(PRO_ANNUAL_MONTHLY_PRICE_USD * 12 * 100);
    expect(DEFAULT_BRAND_COLOR).toMatch(/^#[0-9a-f]{6}$/i);
    expect(FREE_PLAN_FEATURES.length).toBeGreaterThanOrEqual(5);
    expect(PRO_PLAN_FEATURES.length).toBeGreaterThanOrEqual(5);
    for (const item of [...FREE_PLAN_FEATURES, ...PRO_PLAN_FEATURES]) {
      expect(item.toLowerCase()).not.toContain("legally");
      expect(item.toLowerCase()).not.toContain("binding");
    }
  });

  it("enforces Pro custom portal brand color while allowing Free default or unchanged color", () => {
    expect(canUseBrandColor("pro", DEFAULT_BRAND_COLOR, "#0ea5e9")).toBe(true);
    expect(canUseBrandColor("free", DEFAULT_BRAND_COLOR, DEFAULT_BRAND_COLOR)).toBe(true);
    expect(canUseBrandColor("free", DEFAULT_BRAND_COLOR, "#4F46E5")).toBe(true);
    expect(canUseBrandColor("free", DEFAULT_BRAND_COLOR, "#0ea5e9")).toBe(false);
    // Downgraded Free workspace retaining its existing color without modifying it is allowed
    expect(canUseBrandColor("free", "#0ea5e9", "#0ea5e9")).toBe(true);
    expect(canUseBrandColor("free", "#0ea5e9", "#ec4899")).toBe(false);
  });

  it("ships 3 valid starter templates (Website, Branding, App MVP) with balanced milestones", () => {
    expect(STARTER_TEMPLATES.map((t) => t.label)).toEqual(["Website", "Branding", "App MVP"]);
    for (const tpl of STARTER_TEMPLATES) {
      const draft = tpl.build();
      expect(draft.deliverables.length).toBeGreaterThanOrEqual(3);
      expect(draft.outOfScope.length).toBeGreaterThanOrEqual(3);
      const sum = draft.milestones.reduce((acc, m) => acc + m.amount, 0);
      expect(sum).toBe(tpl.suggestedTotal);
    }
  });
});
