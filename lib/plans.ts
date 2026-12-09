import type { PlanTier } from "@/types/database";

export const FREE_MAX_ACTIVE_PROJECTS = 3;
export const FREE_MAX_CHANGE_ORDERS_PER_PROJECT = 1;
export const PRO_MONTHLY_PRICE_USD = 29;
export const PRO_ANNUAL_MONTHLY_PRICE_USD = 23;
export const PRO_ANNUAL_TOTAL_CENTS = 27600;
export const PRO_MONTHLY_PRICE_CENTS = 2900;
export const DEFAULT_BRAND_COLOR = "#4f46e5";

export function isProPlan(tier: PlanTier | null | undefined): boolean {
  return tier === "pro";
}

export function canCreateActiveProject(
  tier: PlanTier | null | undefined,
  activeProjectCount: number,
): boolean {
  if (isProPlan(tier)) return true;
  return activeProjectCount < FREE_MAX_ACTIVE_PROJECTS;
}

export function canCreateChangeOrder(
  tier: PlanTier | null | undefined,
  existingChangeOrderCount: number,
): boolean {
  if (isProPlan(tier)) return true;
  return existingChangeOrderCount < FREE_MAX_CHANGE_ORDERS_PER_PROJECT;
}
