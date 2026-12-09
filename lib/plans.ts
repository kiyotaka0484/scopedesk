import type { PlanTier } from "@/types/database";

export const FREE_MAX_ACTIVE_PROJECTS = 3;
export const FREE_MAX_CHANGE_ORDERS_PER_PROJECT = 1;
export const PRO_MONTHLY_PRICE_USD = 29;
export const PRO_ANNUAL_MONTHLY_PRICE_USD = 23;
export const PRO_ANNUAL_TOTAL_CENTS = 27600;
export const PRO_MONTHLY_PRICE_CENTS = 2900;
export const DEFAULT_BRAND_COLOR = "#4f46e5";

/**
 * Single source of truth for plan feature lists rendered on both the marketing
 * pricing section and the in-app billing page. Every item matches actual
 * server-side behavior and gating.
 */
export const FREE_PLAN_FEATURES: readonly string[] = [
  `Up to ${FREE_MAX_ACTIVE_PROJECTS} active proposals & projects`,
  "Scope-Creep Shield (deliverables + explicit exclusions)",
  "No-login Client Approval Portal & print/PDF export",
  "Signed and locked scope with timestamped SHA-256 audit trail",
  `${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} priced change order per project`,
  "AI Scope Drafter & 3 starter proposal templates",
  "Milestone payment status tracking",
];

export const PRO_PLAN_FEATURES: readonly string[] = [
  "Unlimited active proposals & archives",
  "Unlimited priced change orders per project",
  "Custom agency brand color on client portals",
  "Everything in Free: Scope-Creep Shield, audit trail & PDF export",
  "AI Scope Drafter & 3 starter proposal templates",
  "Milestone payment status tracking",
];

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
