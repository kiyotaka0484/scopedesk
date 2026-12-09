"use client";

import { useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { updateMilestoneStatusAction } from "@/app/dashboard/actions";
import { MilestoneStatusBadge } from "@/components/project/status-badge";
import { Button } from "@/components/ui/button";
import type { MilestoneStatus } from "@/types/database";

export function MilestoneStatusControl({
  milestoneId,
  projectId,
  status,
  canEdit,
}: {
  milestoneId: string;
  projectId: string;
  status: MilestoneStatus;
  canEdit: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function setStatus(nextStatus: MilestoneStatus) {
    startTransition(async () => {
      const res = await updateMilestoneStatusAction({
        milestoneId,
        projectId,
        status: nextStatus,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not update milestone status.");
        return;
      }
      toast.success(
        nextStatus === "paid" ? "Milestone marked as paid." : "Milestone status updated.",
      );
    });
  }

  if (!canEdit) {
    return <MilestoneStatusBadge status={status} />;
  }

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label="Milestone status"
        value={status}
        disabled={isPending}
        onChange={(e) => setStatus(e.target.value as MilestoneStatus)}
        className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
      >
        <option value="pending">Pending</option>
        <option value="in_progress">In progress</option>
        <option value="paid">Paid</option>
      </select>

      {status !== "paid" && (
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={isPending}
          onClick={() => setStatus("paid")}
          className="border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100"
        >
          {isPending ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Check className="size-3" />
          )}
          Mark Paid
        </Button>
      )}
    </div>
  );
}
