import { createHash } from "node:crypto";

import type {
  ChangeOrderSource,
  ChangeOrderStatus,
  ProjectStatus,
  ScopeItemType,
} from "@/types/database";

export type SnapshotScopeItem = {
  title: string;
  description?: string | null;
  type: ScopeItemType;
  sort_order: number;
};

export type SnapshotMilestone = {
  title: string;
  amount: number | string;
  due_date?: string | null;
  sort_order: number;
};

export function normalizeMoney(value: number | string): string {
  const num = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

/**
 * Deterministic canonical JSON snapshot of the signed proposal terms.
 * Changing any deliverable, exclusion, milestone, summary, title, or total
 * produces a different SHA-256 hash.
 */
export function buildCanonicalScopeSnapshot(input: {
  title: string;
  summary?: string | null;
  totalAmount: number | string;
  currency: string;
  scopeItems: SnapshotScopeItem[];
  milestones: SnapshotMilestone[];
}): string {
  const sortItems = (type: ScopeItemType) =>
    input.scopeItems
      .filter((item) => item.type === type)
      .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title))
      .map((item) => ({
        title: item.title.trim(),
        description: (item.description ?? "").trim(),
      }));

  const milestones = [...input.milestones]
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title))
    .map((m) => ({
      title: m.title.trim(),
      amount: normalizeMoney(m.amount),
      dueDate: (m.due_date ?? "").trim(),
    }));

  return JSON.stringify({
    version: 1,
    title: input.title.trim(),
    summary: (input.summary ?? "").trim(),
    currency: input.currency.trim().toUpperCase(),
    totalAmount: normalizeMoney(input.totalAmount),
    deliverables: sortItems("deliverable"),
    outOfScope: sortItems("out_of_scope"),
    milestones,
  });
}

export function buildCanonicalChangeOrderSnapshot(input: {
  orderId: string;
  projectId: string;
  title: string;
  description?: string | null;
  addedAmount: number | string;
  addedDays: number;
}): string {
  return JSON.stringify({
    version: 1,
    orderId: input.orderId,
    projectId: input.projectId,
    title: input.title.trim(),
    description: (input.description ?? "").trim(),
    addedAmount: normalizeMoney(input.addedAmount),
    addedDays: input.addedDays,
  });
}

export function computeSha256Hex(payload: string): string {
  return createHash("sha256").update(payload, "utf8").digest("hex");
}

export function hashIpAddress(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip}`, "utf8").digest("hex");
}

export function canApproveProposal(
  status: ProjectStatus,
  lockedAt: string | null,
): { ok: true } | { ok: false; status: number; error: string } {
  if (status === "draft") {
    return { ok: false, status: 404, error: "Proposal not found." };
  }
  if (status !== "sent" || lockedAt !== null) {
    return {
      ok: false,
      status: 409,
      error: "This proposal has already been signed and locked.",
    };
  }
  return { ok: true };
}

export function canRequestChangeOrder(
  status: ProjectStatus,
): { ok: true } | { ok: false; status: number; error: string } {
  if (status === "draft") {
    return { ok: false, status: 404, error: "Proposal not found." };
  }
  if (status !== "approved") {
    return {
      ok: false,
      status: 409,
      error:
        status === "sent"
          ? "Sign and lock the base scope before submitting change requests."
          : "Completed projects cannot accept new change requests.",
    };
  }
  return { ok: true };
}

export function canDecideChangeOrder(
  projectStatus: ProjectStatus,
  order: { status: ChangeOrderStatus; requested_by: ChangeOrderSource } | null,
): { ok: true } | { ok: false; status: number; error: string } {
  if (projectStatus === "draft") {
    return { ok: false, status: 404, error: "Proposal not found." };
  }
  if (projectStatus !== "approved") {
    return {
      ok: false,
      status: 409,
      error: "Change orders can only be decided on active, signed projects.",
    };
  }
  if (!order) {
    return { ok: false, status: 404, error: "Change order not found." };
  }
  if (order.status !== "pending") {
    return {
      ok: false,
      status: 409,
      error: "This change order has already been decided.",
    };
  }
  if (order.requested_by !== "agency") {
    return {
      ok: false,
      status: 409,
      error: "This change request is still awaiting a quote from the agency.",
    };
  }
  return { ok: true };
}
