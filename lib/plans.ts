import type { ChangeOrderStatus, PlanTier } from "@/types/database";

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
  `${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} non-declined change order per project (clients can always request more; Pro unlocks quoting beyond 1)`,
  "AI Scope Drafter & 3 starter proposal templates",
  "Milestone payment status tracking",
];

export const PRO_PLAN_FEATURES: readonly string[] = [
  "Unlimited active proposals & archives",
  "Unlimited priced change orders & client-request quotes per project",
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

/**
 * Counts every change order on a project that consumes Free-tier allowance:
 * ALL non-rejected change orders regardless of source (`agency` or `client`).
 *
 * Declined (`rejected`) orders do not count, so revising & re-sending a declined
 * change order counts only once (the new pending revision). Pass `excludeId` when
 * checking whether quoting an existing client request is allowed.
 */
export function countCountedChangeOrders(
  orders: ReadonlyArray<{ id?: string; status: ChangeOrderStatus }>,
  options?: { excludeId?: string },
): number {
  return orders.filter((order) => {
    if (order.status === "rejected") return false;
    if (options?.excludeId && order.id === options.excludeId) return false;
    return true;
  }).length;
}

export function canCreateChangeOrder(
  tier: PlanTier | null | undefined,
  existingChangeOrderCount: number,
): boolean {
  if (isProPlan(tier)) return true;
  return existingChangeOrderCount < FREE_MAX_CHANGE_ORDERS_PER_PROJECT;
}

/**
 * Single source of truth for Free/Pro change-order gating across:
 *   - creating a new agency change order
 *   - quoting a client-submitted change request (pass `{ excludeId: order.id }`)
 *   - revising & re-sending a declined change order
 */
export function canAddOrQuoteChangeOrder(
  tier: PlanTier | null | undefined,
  orders: ReadonlyArray<{ id?: string; status: ChangeOrderStatus }>,
  options?: { excludeId?: string },
): boolean {
  if (isProPlan(tier)) return true;
  return countCountedChangeOrders(orders, options) < FREE_MAX_CHANGE_ORDERS_PER_PROJECT;
}

/**
 * Free workspaces keep the default ScopeDesk brand color (or their existing saved
 * value if they downgraded from Pro without changing color). Only Pro workspaces
 * may pick a new custom brand color.
 */
export function canUseBrandColor(
  tier: PlanTier | null | undefined,
  currentBrandColor: string | null | undefined,
  requestedBrandColor: string,
): boolean {
  if (isProPlan(tier)) return true;
  const requested = requestedBrandColor.trim().toLowerCase();
  const current = (currentBrandColor ?? DEFAULT_BRAND_COLOR).trim().toLowerCase();
  return requested === DEFAULT_BRAND_COLOR || requested === current;
}
