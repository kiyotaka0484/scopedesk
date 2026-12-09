"use client";

import { useSyncExternalStore } from "react";

/**
 * Lightweight client store tracking project IDs currently being deleted in the
 * background so navigation from `/dashboard/projects/[id]` -> `/dashboard`
 * hides the deleted card immediately with zero flash, and rolls back cleanly if
 * the server delete fails.
 */
let deletingIds = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function markProjectDeleting(projectId: string) {
  if (deletingIds.has(projectId)) return;
  deletingIds = new Set(deletingIds);
  deletingIds.add(projectId);
  emit();
}

export function unmarkProjectDeleting(projectId: string) {
  if (!deletingIds.has(projectId)) return;
  deletingIds = new Set(deletingIds);
  deletingIds.delete(projectId);
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return deletingIds;
}

const EMPTY_SET = new Set<string>();
function getServerSnapshot() {
  return EMPTY_SET;
}

export function useOptimisticDeletedProjectIds(): Set<string> {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
