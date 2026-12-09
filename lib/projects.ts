import type { ChangeOrder, Milestone, ProjectStatus, ScopeItem } from "@/types/database";

type AmountLike = { added_amount: number | string; status: ChangeOrder["status"] };

/** Base contract + every client-approved change order. */
export function contractTotal(baseAmount: number | string, changeOrders: AmountLike[]) {
  const approved = changeOrders
    .filter((co) => co.status === "approved")
    .reduce((sum, co) => sum + Number(co.added_amount), 0);
  return Number(baseAmount) + approved;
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
  return milestones
    .filter((m) => m.status === "paid")
    .reduce((sum, m) => sum + Number(m.amount), 0);
}

export const projectStatusLabel: Record<ProjectStatus, string> = {
  draft: "Draft",
  sent: "Awaiting signature",
  approved: "Signed & locked",
  completed: "Completed",
};

export function isLocked(status: ProjectStatus) {
  return status === "approved" || status === "completed";
}

/** Builds a readable, unguessable public slug, e.g. "brand-refresh-k3j9x2mq". */
export function generatePublicSlug(title: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => (b % 36).toString(36)).join("");
  return base ? `${base}-${suffix}` : `proposal-${suffix}`;
}
