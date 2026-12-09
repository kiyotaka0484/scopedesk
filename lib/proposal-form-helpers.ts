import { roundCurrency } from "@/lib/projects";
import {
  SUPPORTED_CURRENCIES,
  type ProposalInput,
  type SupportedCurrency,
} from "@/lib/validations";
import type { MilestoneStatus } from "@/types/database";

export type ScopeDraftRow = {
  key: string;
  id?: string;
  title: string;
  description: string;
};

export type MilestoneDraftRow = {
  key: string;
  id?: string;
  title: string;
  amount: string;
  dueDate: string;
  status?: MilestoneStatus;
};

export type ProposalInitialValues = {
  id: string;
  title: string;
  clientName: string;
  clientEmail: string;
  summary: string;
  currency: SupportedCurrency;
  status: "draft" | "sent";
  deliverables: { id?: string; title: string; description: string }[];
  outOfScope: { id?: string; title: string; description: string }[];
  milestones: {
    id?: string;
    title: string;
    amount: number;
    dueDate: string;
    status?: MilestoneStatus;
  }[];
};

export type ProposalDraftState = {
  title: string;
  clientName: string;
  clientEmail: string;
  summary: string;
  currency: SupportedCurrency;
  deliverables: ScopeDraftRow[];
  outOfScope: ScopeDraftRow[];
  milestones: MilestoneDraftRow[];
};

export function makeDraftRowKey(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function moveDraftItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

export function resolveProposalCurrency(
  initialCurrency: string | undefined,
  defaultCurrency: string | undefined,
): SupportedCurrency {
  const candidate = initialCurrency ?? defaultCurrency;
  return SUPPORTED_CURRENCIES.includes(candidate as SupportedCurrency)
    ? (candidate as SupportedCurrency)
    : "USD";
}

export function serializeProposalDraft(state: ProposalDraftState): string {
  return JSON.stringify({
    title: state.title,
    clientName: state.clientName,
    clientEmail: state.clientEmail,
    summary: state.summary,
    currency: state.currency,
    deliverables: state.deliverables.map((d) => ({
      id: d.id ?? null,
      title: d.title,
      description: d.description,
    })),
    outOfScope: state.outOfScope.map((o) => ({
      id: o.id ?? null,
      title: o.title,
      description: o.description,
    })),
    milestones: state.milestones.map((m) => ({
      id: m.id ?? null,
      title: m.title,
      amount: m.amount,
      dueDate: m.dueDate,
    })),
  });
}

export function buildInitialDeliverables(initial?: ProposalInitialValues): ScopeDraftRow[] {
  return initial?.deliverables.length
    ? initial.deliverables.map((d) => ({
        key: makeDraftRowKey("del"),
        id: d.id,
        title: d.title,
        description: d.description,
      }))
    : [{ key: makeDraftRowKey("del"), title: "", description: "" }];
}

export function buildInitialOutOfScope(initial?: ProposalInitialValues): ScopeDraftRow[] {
  return initial?.outOfScope.length
    ? initial.outOfScope.map((o) => ({
        key: makeDraftRowKey("oos"),
        id: o.id,
        title: o.title,
        description: o.description,
      }))
    : [{ key: makeDraftRowKey("oos"), title: "", description: "" }];
}

export function buildInitialMilestones(initial?: ProposalInitialValues): MilestoneDraftRow[] {
  return initial?.milestones.length
    ? initial.milestones.map((m) => ({
        key: makeDraftRowKey("ms"),
        id: m.id,
        title: m.title,
        amount: String(m.amount),
        dueDate: m.dueDate,
        status: m.status,
      }))
    : [{ key: makeDraftRowKey("ms"), title: "", amount: "", dueDate: "" }];
}

export function calculateMilestonesTotal(milestones: ReadonlyArray<MilestoneDraftRow>): number {
  return roundCurrency(
    milestones.reduce((sum, m) => {
      const trimmed = m.amount.trim();
      if (trimmed === "") return sum;
      const val = Number(trimmed);
      return sum + (Number.isFinite(val) && val >= 0 ? val : 0);
    }, 0),
  );
}

export function countPopulatedMilestones(milestones: ReadonlyArray<MilestoneDraftRow>): number {
  return milestones.filter((m) => m.title.trim() !== "" || m.amount.trim() !== "").length;
}

export function buildProposalPayload(
  state: ProposalDraftState,
  targetStatus: "draft" | "sent",
): ProposalInput {
  return {
    title: state.title,
    clientName: state.clientName,
    clientEmail: state.clientEmail,
    summary: state.summary,
    currency: state.currency,
    status: targetStatus,
    deliverables: state.deliverables
      .filter((d) => d.title.trim() !== "" || d.description.trim() !== "")
      .map((d) => ({ id: d.id, title: d.title, description: d.description })),
    outOfScope: state.outOfScope
      .filter((o) => o.title.trim() !== "" || o.description.trim() !== "")
      .map((o) => ({ id: o.id, title: o.title, description: o.description })),
    milestones: state.milestones
      .filter((m) => m.title.trim() !== "" || m.amount.trim() !== "")
      .map((m) => ({
        id: m.id,
        title: m.title,
        amount: m.amount.trim(),
        dueDate: m.dueDate,
      })),
  };
}

/**
 * Replaces draft milestone rows when applying an AI draft or starter template
 * while always preserving existing milestones that have already been marked paid.
 */
export function mergeMilestonesPreservingPaid(
  existing: ReadonlyArray<MilestoneDraftRow>,
  incoming: ReadonlyArray<{ title: string; amount: number; dueDate?: string | null }>,
): MilestoneDraftRow[] {
  const paidExisting = existing.filter((m) => m.status === "paid");
  const nextRows: MilestoneDraftRow[] = incoming.map((m) => ({
    key: makeDraftRowKey("ms"),
    title: m.title,
    amount: String(m.amount),
    dueDate: m.dueDate ?? "",
  }));
  return [...paidExisting, ...nextRows];
}
