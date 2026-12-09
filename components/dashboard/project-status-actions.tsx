"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileEdit,
  Loader2,
  RotateCcw,
  Send,
} from "lucide-react";
import { toast } from "sonner";

import {
  duplicateProjectAction,
  updateProjectStatusAction,
} from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { DeleteProjectDialog } from "@/components/dashboard/delete-project-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency, pluralize } from "@/lib/format";
import { evaluateProjectCompletion } from "@/lib/project-rules";
import type { ProjectStatus } from "@/types/database";

type PendingActionKind = "send" | "draft" | "complete" | "reopen" | "duplicate" | null;

export function ProjectStatusActions({
  projectId,
  projectTitle,
  publicSlug,
  status,
  onOptimisticStatus,
  clientName,
  clientEmail,
  currency,
  baseTotal,
  milestoneTotal,
  milestoneCount,
  contractTotalAmount,
  paidTotal,
  deliverablesDone,
  deliverablesTotal,
  unpaidMilestoneCount,
  atProjectLimit = false,
}: {
  projectId: string;
  projectTitle: string;
  publicSlug: string;
  status: ProjectStatus;
  onOptimisticStatus?: (next: ProjectStatus) => void;
  clientName: string;
  clientEmail: string | null;
  currency: string;
  baseTotal: number;
  milestoneTotal: number;
  milestoneCount: number;
  contractTotalAmount: number;
  paidTotal: number;
  deliverablesDone: number;
  deliverablesTotal: number;
  unpaidMilestoneCount: number;
  atProjectLimit?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<PendingActionKind>(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [completeAnyway, setCompleteAnyway] = useState(false);

  const completionCheck = evaluateProjectCompletion({
    status,
    deliverablesDone,
    deliverablesTotal,
    paidTotal,
    contractTotal: contractTotalAmount,
    unpaidMilestones: unpaidMilestoneCount,
  });
  const hasCompletionWarnings = completionCheck.canTransition && completionCheck.hasWarnings;

  async function copyPortalUrl(slug: string) {
    const url = `${window.location.origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Client portal link copied to clipboard.");
    } catch {
      toast.error("Could not copy link automatically.");
    }
  }

  function transitionStatus(
    actionKind: Exclude<PendingActionKind, null | "duplicate">,
    nextStatus: ProjectStatus,
    successMessage: string,
    options?: { forceComplete?: boolean; onSuccess?: () => void },
  ) {
    setPendingAction(actionKind);
    startTransition(async () => {
      try {
        onOptimisticStatus?.(nextStatus);
        const res = await updateProjectStatusAction({
          projectId,
          status: nextStatus,
          forceComplete: options?.forceComplete,
        });
        if (!res.ok) {
          if (res.code === "PLAN_LIMIT_PROJECTS") setUpgradeOpen(true);
          toast.error(res.error ?? "Could not update proposal status.");
          return;
        }

        options?.onSuccess?.();
        router.refresh();

        if (nextStatus === "sent") {
          const slug = res.data?.publicSlug ?? publicSlug;
          if (res.data?.emailSent) {
            toast.success("Proposal emailed to client and portal link is live.");
          } else {
            toast.success(
              "Proposal marked as Sent. Share the client portal link directly:",
              {
                action: {
                  label: "Copy link",
                  onClick: () => void copyPortalUrl(slug),
                },
              },
            );
          }
          return;
        }

        toast.success(successMessage);
      } finally {
        setPendingAction(null);
      }
    });
  }

  function handleDuplicate() {
    if (atProjectLimit) {
      setUpgradeOpen(true);
      return;
    }

    setPendingAction("duplicate");
    startTransition(async () => {
      try {
        const res = await duplicateProjectAction(projectId);
        if (!res.ok) {
          if (res.code === "PLAN_LIMIT_PROJECTS") setUpgradeOpen(true);
          toast.error(res.error ?? "Could not duplicate proposal.");
          return;
        }

        toast.success("Proposal duplicated as a new draft.");
        if (res.id) {
          router.push(`/dashboard/projects/${res.id}`);
        } else {
          router.refresh();
        }
      } finally {
        setPendingAction(null);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="projects"
      />

      {/* Confirm Send to Client Dialog */}
      <Dialog open={sendDialogOpen} onOpenChange={setSendDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send proposal to client?</DialogTitle>
            <DialogDescription>
              This publishes the shareable client portal link for{" "}
              <span className="font-medium text-zinc-900">{projectTitle}</span>
              {clientEmail
                ? " and emails an invitation to your client."
                : "."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Client</span>
              <span className="font-medium text-zinc-950">{clientName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Client email</span>
              <span className="font-medium text-zinc-950">
                {clientEmail || "Not set (copy link manually)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-2">
              <span className="text-zinc-500">Proposal total</span>
              <span className="tabular font-semibold text-zinc-950">
                {formatCurrency(baseTotal, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">
                Milestone sum ({pluralize(milestoneCount, "milestone")})
              </span>
              <span className="tabular font-semibold text-zinc-950">
                {formatCurrency(milestoneTotal, currency)}
              </span>
            </div>
          </div>

          {baseTotal <= 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p>
                This proposal has a <strong>{formatCurrency(0, currency)}</strong> total. Confirm
                this is intentional before sending it to your client.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setSendDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={() =>
                transitionStatus(
                  "send",
                  "sent",
                  "Proposal marked as Sent. Client portal link is live.",
                  {
                    onSuccess: () => setSendDialogOpen(false),
                  },
                )
              }
            >
              {isPending && pendingAction === "send" ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Sending…
                </>
              ) : (
                <>
                  <Send className="size-3.5" />
                  {baseTotal <= 0 ? "Confirm & Send ($0)" : "Confirm & Send"}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Mark Completed Dialog */}
      <Dialog
        open={completeDialogOpen}
        onOpenChange={(nextOpen) => {
          setCompleteDialogOpen(nextOpen);
          if (!nextOpen) setCompleteAnyway(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mark project as completed?</DialogTitle>
            <DialogDescription>
              Review deliverable progress and milestone payments before closing{" "}
              <span className="font-medium text-zinc-900">{projectTitle}</span>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Deliverables completed</span>
              <span className="tabular font-semibold text-zinc-950">
                {deliverablesDone}/{deliverablesTotal}
                {completionCheck.canTransition && completionCheck.incompleteDeliverables > 0 && (
                  <span className="ml-1.5 text-amber-700">
                    ({completionCheck.incompleteDeliverables} incomplete)
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Paid to date</span>
              <span className="tabular font-semibold text-zinc-950">
                {formatCurrency(paidTotal, currency)} /{" "}
                {formatCurrency(contractTotalAmount, currency)}
              </span>
            </div>
            {completionCheck.canTransition &&
              (completionCheck.unpaidAmount > 0 || completionCheck.unpaidMilestones > 0) && (
                <div className="flex items-center justify-between gap-2 text-amber-800">
                  <span>Remaining unpaid</span>
                  <span className="tabular font-semibold">
                    {formatCurrency(completionCheck.unpaidAmount, currency)} (
                    {pluralize(completionCheck.unpaidMilestones, "milestone")})
                  </span>
                </div>
              )}
          </div>

          {hasCompletionWarnings && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <p>
                  This project still has incomplete deliverables or unpaid milestones. Check the box
                  below if you still want to mark it completed.
                </p>
              </div>
              <label className="flex cursor-pointer items-start gap-2 font-medium text-amber-950">
                <Checkbox
                  checked={completeAnyway}
                  onCheckedChange={(checked) => setCompleteAnyway(Boolean(checked))}
                  className="mt-0.5"
                />
                <span>Complete anyway</span>
              </label>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setCompleteDialogOpen(false);
                setCompleteAnyway(false);
              }}
            >
              Cancel
            </Button>
            <span
              title={
                hasCompletionWarnings && !completeAnyway
                  ? 'Check "Complete anyway" above to confirm'
                  : undefined
              }
              className={
                hasCompletionWarnings && !completeAnyway
                  ? "inline-flex cursor-not-allowed"
                  : "inline-flex"
              }
            >
              <Button
                type="button"
                disabled={isPending || (hasCompletionWarnings && !completeAnyway)}
                onClick={() =>
                  transitionStatus("complete", "completed", "Project marked as Completed.", {
                    forceComplete: hasCompletionWarnings ? completeAnyway : false,
                    onSuccess: () => {
                      setCompleteDialogOpen(false);
                      setCompleteAnyway(false);
                    },
                  })
                }
              >
                {isPending && pendingAction === "complete" ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Completing…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    Confirm Completed
                  </>
                )}
              </Button>
            </span>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {status === "draft" && (
        <Button
          type="button"
          size="sm"
          disabled={isPending}
          onClick={() => setSendDialogOpen(true)}
        >
          {isPending && pendingAction === "send" ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Sending…
            </>
          ) : (
            <>
              <Send className="size-3.5" />
              Send to client
            </>
          )}
        </Button>
      )}

      {status === "sent" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() =>
            transitionStatus(
              "draft",
              "draft",
              "Proposal moved back to Draft (portal link paused).",
            )
          }
        >
          {isPending && pendingAction === "draft" ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Moving…
            </>
          ) : (
            <>
              <FileEdit className="size-3.5" />
              Move to Draft
            </>
          )}
        </Button>
      )}

      {status === "approved" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => {
            setCompleteAnyway(false);
            setCompleteDialogOpen(true);
          }}
          className="border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100"
        >
          {isPending && pendingAction === "complete" ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Completing…
            </>
          ) : (
            <>
              <CheckCircle2 className="size-3.5" />
              Mark Completed
            </>
          )}
        </Button>
      )}

      {status === "completed" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() =>
            transitionStatus("reopen", "approved", "Project reopened as Active & Locked.")
          }
        >
          {isPending && pendingAction === "reopen" ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Reopening…
            </>
          ) : (
            <>
              <RotateCcw className="size-3.5" />
              Reopen Project
            </>
          )}
        </Button>
      )}

      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={handleDuplicate}
      >
        {isPending && pendingAction === "duplicate" ? (
          <>
            <Loader2 className="size-3.5 animate-spin" />
            Duplicating…
          </>
        ) : (
          <>
            <Copy className="size-3.5" />
            Duplicate
          </>
        )}
      </Button>

      <DeleteProjectDialog
        projectId={projectId}
        projectTitle={projectTitle}
        variant="outline"
        size="sm"
        showLabel
        redirectToDashboard
      />
    </div>
  );
}
