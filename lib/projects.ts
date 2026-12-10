import type { ChangeOrder, Milestone, ScopeItem } from "@/types/database";

type AmountLike = { added_amount: number | string; status: ChangeOrder["status"] };

export function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

/** Base contract + every client-approved change order. */
export function contractTotal(baseAmount: number | string, changeOrders: AmountLike[]) {
  const approved = changeOrders
    .filter((co) => co.status === "approved")
    .reduce((sum, co) => sum + Number(co.added_amount), 0);
  return roundCurrency(Number(baseAmount) + approved);
}

/** Sum of all scheduled milestone amounts. */
export function milestoneSum(milestones: Pick<Milestone, "amount">[]) {
  return roundCurrency(milestones.reduce((sum, m) => sum + Number(m.amount), 0));
}

export function formatChangeOrderMilestoneTitle(changeOrderTitle: string) {
  return `Change order: ${changeOrderTitle.trim()}`.slice(0, 200);
}

/** Builds the pending milestone row appended when a client approves a change order. */
export function buildApprovedChangeOrderMilestone(input: {
  projectId: string;
  changeOrderTitle: string;
  addedAmount: number | string;
  existingMilestones: Pick<Milestone, "sort_order">[];
}) {
  const maxSortOrder = input.existingMilestones.reduce(
    (max, m) => (m.sort_order > max ? m.sort_order : max),
    -1,
  );

  return {
    project_id: input.projectId,
    title: formatChangeOrderMilestoneTitle(input.changeOrderTitle),
    amount: roundCurrency(Number(input.addedAmount)),
    due_date: null,
    status: "pending" as const,
    sort_order: maxSortOrder + 1,
  };
}

/**
 * Verifies the money-plan invariant: sum(milestones) equals base contract total
 * plus all client-approved change orders (within rounding tolerance).
 */
export function isMoneyPlanBalanced(input: {
  baseAmount: number | string;
  milestones: Pick<Milestone, "amount">[];
  changeOrders: AmountLike[];
}): boolean {
  const scheduled = milestoneSum(input.milestones);
  const expected = contractTotal(input.baseAmount, input.changeOrders);
  return Math.abs(scheduled - expected) < 0.005;
}

export function approvedExtraDays(changeOrders: Pick<ChangeOrder, "added_days" | "status">[]) {
  return changeOrders
    .filter((co) => co.status === "approved")
    .reduce((sum, co) => sum + co.added_days, 0);
}

export function deliverableProgress(items: Pick<ScopeItem, "type" | "is_completed">[]) {
  const deliverables = items.filter((i) => i.type === "deliverable");
  const done = deliverables.filter((i) => i.is_completed).length;
  return {
    done,
    total: deliverables.length,
    percent: deliverables.length ? Math.round((done / deliverables.length) * 100) : 0,
  };
}

export function paidAmount(milestones: Pick<Milestone, "amount" | "status">[]) {
  return roundCurrency(
    milestones
      .filter((m) => m.status === "paid")
      .reduce((sum, m) => sum + Number(m.amount), 0),
  );
}

/**
 * Builds a readable, unguessable capability slug with a 128-bit
 * cryptographically random base36 suffix (16 random bytes converted via BigInt
 * with zero modulo bias), e.g. "brand-refresh-0a1b2c...".
 */
export function generatePublicSlug(title: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  const bytes = new Uint8Array(16); // 128 bits of CSPRNG entropy
  crypto.getRandomValues(bytes);
  let value = BigInt(0);
  for (const byte of bytes) {
    value = (value << BigInt(8)) | BigInt(byte);
  }
  // 36^25 > 2^128: fixed-width 25-char base36 encodes all 128 bits bijectively without modulo bias.
  const suffix = value.toString(36).padStart(25, "0");
  return base ? `${base}-${suffix}` : `proposal-${suffix}`;
}
