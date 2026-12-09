"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { updateMilestoneStatusAction } from "@/app/dashboard/actions";
import { MilestoneStatusBadge } from "@/components/project/status-badge";
import { Button } from "@/components/ui/button";
import {
  COMPLETED_PROJECT_READONLY_REASON,
  UNSIGNED_MILESTONE_PAID_REASON,
} from "@/lib/project-rules";
import type { MilestoneStatus } from "@/types/database";

export function MilestoneStatusControl({
  milestoneId,
  projectId,
  status,
  canEdit,
  canMarkPaid = true,
  markPaidDisabledReason = UNSIGNED_MILESTONE_PAID_REASON,
  readOnlyReason = COMPLETED_PROJECT_READONLY_REASON,
  pending: externalPending,
  onStatusChange,
}: {
  milestoneId: string;
  projectId: string;
  status: MilestoneStatus;
  canEdit: boolean;
  canMarkPaid?: boolean;
  markPaidDisabledReason?: string;
  readOnlyReason?: string;
  pending?: boolean;
  onStatusChange?: (nextStatus: MilestoneStatus) => void;
}) {
  const router = useRouter();
  const [internalPending, startTransition] = useTransition();
  const [internalOptimisticStatus, setInternalOptimisticStatus] = useOptimistic<
    MilestoneStatus,
    MilestoneStatus
  >(status, (_current, next) => next);

  const isControlled = typeof onStatusChange === "function";
  const isPending = isControlled ? Boolean(externalPending) : internalPending;
  const displayStatus = isControlled ? status : internalOptimisticStatus;

  function setStatus(nextStatus: MilestoneStatus) {
    if ((nextStatus === "paid" || nextStatus === "in_progress") && !canMarkPaid) {
      toast.error(markPaidDisabledReason);
      return;
    }

    if (isControlled) {
      onStatusChange(nextStatus);
      return;
    }

    startTransition(async () => {
      setInternalOptimisticStatus(nextStatus);
      const res = await updateMilestoneStatusAction({
        milestoneId,
        projectId,
        status: nextStatus,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not update milestone status.");
        return;
      }
      router.refresh();
      toast.success(
        nextStatus === "paid" ? "Milestone marked as paid." : "Milestone status updated.",
      );
    });
  }

  if (!canEdit) {
    return (
      <span title={readOnlyReason} className="inline-flex">
        <MilestoneStatusBadge status={displayStatus} />
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label="Milestone status"
        value={displayStatus}
        disabled={isPending}
        title={!canMarkPaid ? markPaidDisabledReason : undefined}
        onChange={(e) => setStatus(e.target.value as MilestoneStatus)}
        className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
      >
        <option value="pending">Pending</option>
        <option value="in_progress" disabled={!canMarkPaid}>
          {canMarkPaid ? "In progress" : "In progress (sign proposal first)"}
        </option>
        <option value="paid" disabled={!canMarkPaid}>
          {canMarkPaid ? "Paid" : "Paid (sign proposal first)"}
        </option>
      </select>

      {isPending && displayStatus === "paid" && (
        <Loader2 className="size-3.5 animate-spin text-emerald-600" aria-label="Updating milestone" />
      )}

      {displayStatus !== "paid" && (
        <span
          title={!canMarkPaid ? markPaidDisabledReason : "Mark milestone as paid"}
          className={!canMarkPaid ? "inline-flex cursor-not-allowed" : "inline-flex"}
        >
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={isPending || !canMarkPaid}
            onClick={() => setStatus("paid")}
            className="border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 disabled:pointer-events-none"
          >
            {isPending ? (
              <>
                <Loader2 className="size-3 animate-spin" />
                Saving…
              </>
            ) : (
              <>
                <Check className="size-3" />
                Mark Paid
              </>
            )}
          </Button>
        </span>
      )}
    </div>
  );
}
