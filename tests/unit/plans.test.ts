import { describe, expect, it } from "vitest";

import {
  canCreateActiveProject,
  canCreateChangeOrder,
  DEFAULT_BRAND_COLOR,
  FREE_MAX_ACTIVE_PROJECTS,
  FREE_MAX_CHANGE_ORDERS_PER_PROJECT,
  isProPlan,
  PRO_ANNUAL_MONTHLY_PRICE_USD,
  PRO_ANNUAL_TOTAL_CENTS,
  PRO_MONTHLY_PRICE_CENTS,
  PRO_MONTHLY_PRICE_USD,
} from "@/lib/plans";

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

  it("keeps pricing and default branding constants consistent", () => {
    expect(PRO_MONTHLY_PRICE_CENTS).toBe(PRO_MONTHLY_PRICE_USD * 100);
    expect(PRO_ANNUAL_TOTAL_CENTS).toBe(PRO_ANNUAL_MONTHLY_PRICE_USD * 12 * 100);
    expect(DEFAULT_BRAND_COLOR).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
