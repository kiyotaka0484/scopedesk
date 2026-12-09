import { roundCurrency } from "@/lib/projects";
import type { MilestoneStatus, ScopeItemType } from "@/types/database";

export type ExistingScopeRecord = {
  id: string;
  is_completed: boolean;
  type: ScopeItemType;
  created_at: string;
};

export type IncomingScopeInput = {
  id?: string;
  title: string;
  description: string | null;
};

export type ScopeUpsertRow = {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  type: ScopeItemType;
  is_completed: boolean;
  sort_order: number;
  created_at: string;
};

export type ScopeInsertRow = {
  project_id: string;
  title: string;
  description: string | null;
  type: ScopeItemType;
  is_completed: boolean;
  sort_order: number;
};

export type ScopeReconcilePlan = {
  toUpsert: ScopeUpsertRow[];
  toInsert: ScopeInsertRow[];
  toDeleteIds: string[];
};

/**
 * Computes an in-place reconciliation plan for scope items so existing rows are
 * updated by ID (preserving `is_completed` and `created_at`), new rows are
 * inserted, and only explicitly removed rows are deleted.
 */
export function reconcileScopeItems(
  projectId: string,
  existingItems: ExistingScopeRecord[],
  deliverables: IncomingScopeInput[],
  outOfScope: IncomingScopeInput[],
): ScopeReconcilePlan {
  const existingById = new Map(existingItems.map((row) => [row.id, row]));
  const keptIds = new Set<string>();
  const toUpsert: ScopeUpsertRow[] = [];
  const toInsert: ScopeInsertRow[] = [];

  const combined: Array<{ item: IncomingScopeInput; type: ScopeItemType; sortOrder: number }> = [
    ...deliverables.map((item, idx) => ({
      item,
      type: "deliverable" as const,
      sortOrder: idx,
    })),
    ...outOfScope.map((item, idx) => ({
      item,
      type: "out_of_scope" as const,
      sortOrder: deliverables.length + idx,
    })),
  ];

  for (const { item, type, sortOrder } of combined) {
    const matched = item.id && !keptIds.has(item.id) ? existingById.get(item.id) : undefined;
    if (matched) {
      keptIds.add(matched.id);
      toUpsert.push({
        id: matched.id,
        project_id: projectId,
        title: item.title,
        description: item.description,
        type,
        // Out-of-scope rows must always stay uncompleted per DB check constraint.
        is_completed: type === "deliverable" ? matched.is_completed : false,
        sort_order: sortOrder,
        created_at: matched.created_at,
      });
    } else {
      toInsert.push({
        project_id: projectId,
        title: item.title,
        description: item.description,
        type,
        is_completed: false,
        sort_order: sortOrder,
      });
    }
  }

  const toDeleteIds = existingItems
    .filter((row) => !keptIds.has(row.id))
    .map((row) => row.id);

  return { toUpsert, toInsert, toDeleteIds };
}

export type ExistingMilestoneRecord = {
  id: string;
  title: string;
  amount: number | string;
  status: MilestoneStatus;
  created_at: string;
};

export type IncomingMilestoneInput = {
  id?: string;
  title: string;
  amount: number;
  dueDate: string | null;
};

export type MilestoneUpsertRow = {
  id: string;
  project_id: string;
  title: string;
  amount: number;
  due_date: string | null;
  status: MilestoneStatus;
  sort_order: number;
  created_at: string;
};

export type MilestoneInsertRow = {
  project_id: string;
  title: string;
  amount: number;
  due_date: string | null;
  status: "pending";
  sort_order: number;
};

export type MilestoneReconcileResult =
  | {
      ok: true;
      toUpsert: MilestoneUpsertRow[];
      toInsert: MilestoneInsertRow[];
      toDeleteIds: string[];
    }
  | {
      ok: false;
      error: string;
      blockedPaidMilestones: ExistingMilestoneRecord[];
    };

/**
 * Computes an in-place reconciliation plan for payment milestones.
 *
 * - Existing milestones matched by `id` keep their `status` (`paid`,
 *   `in_progress`, `pending`) and `created_at` intact.
 * - Explicitly removing a milestone whose status is already `paid` is rejected
 *   to prevent accidental loss of recorded payments.
 */
export function reconcileMilestones(
  projectId: string,
  existingMilestones: ExistingMilestoneRecord[],
  incomingMilestones: IncomingMilestoneInput[],
): MilestoneReconcileResult {
  const existingById = new Map(existingMilestones.map((m) => [m.id, m]));
  const keptIds = new Set<string>();
  const toUpsert: MilestoneUpsertRow[] = [];
  const toInsert: MilestoneInsertRow[] = [];

  for (let idx = 0; idx < incomingMilestones.length; idx += 1) {
    const incoming = incomingMilestones[idx];
    const matched =
      incoming.id && !keptIds.has(incoming.id) ? existingById.get(incoming.id) : undefined;

    if (matched) {
      keptIds.add(matched.id);
      toUpsert.push({
        id: matched.id,
        project_id: projectId,
        title: incoming.title,
        amount: roundCurrency(incoming.amount),
        due_date: incoming.dueDate,
        status: matched.status,
        sort_order: idx,
        created_at: matched.created_at,
      });
    } else {
      toInsert.push({
        project_id: projectId,
        title: incoming.title,
        amount: roundCurrency(incoming.amount),
        due_date: incoming.dueDate,
        status: "pending",
        sort_order: idx,
      });
    }
  }

  const removed = existingMilestones.filter((m) => !keptIds.has(m.id));
  const blockedPaidMilestones = removed.filter((m) => m.status === "paid");

  if (blockedPaidMilestones.length > 0) {
    const titles = blockedPaidMilestones.map((m) => `"${m.title}"`).join(", ");
    return {
      ok: false,
      error: `Cannot remove a milestone that is already marked Paid (${titles}). Keep paid milestones intact to preserve payment history.`,
      blockedPaidMilestones,
    };
  }

  return {
    ok: true,
    toUpsert,
    toInsert,
    toDeleteIds: removed.map((m) => m.id),
  };
}
