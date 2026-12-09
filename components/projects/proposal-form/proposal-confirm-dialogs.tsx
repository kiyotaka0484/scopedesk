"use client";

import { AlertTriangle, Loader2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency, pluralize } from "@/lib/format";
import type { SupportedCurrency } from "@/lib/validations";

export function ProposalConfirmDialogs({
  sendConfirmOpen,
  onSendConfirmOpenChange,
  zeroTotalSaveOpen,
  onZeroTotalSaveOpenChange,
  pendingNavHref,
  onClearPendingNav,
  onDiscardNavigation,
  clientName,
  clientEmail,
  totalAmount,
  currency,
  milestoneCount,
  isPending,
  submittingAs,
  draftSaveTarget,
  onConfirmSend,
  onConfirmZeroSave,
}: {
  sendConfirmOpen: boolean;
  onSendConfirmOpenChange: (open: boolean) => void;
  zeroTotalSaveOpen: boolean;
  onZeroTotalSaveOpenChange: (open: boolean) => void;
  pendingNavHref: string | null;
  onClearPendingNav: () => void;
  onDiscardNavigation: (targetHref: string) => void;
  clientName: string;
  clientEmail: string;
  totalAmount: number;
  currency: SupportedCurrency;
  milestoneCount: number;
  isPending: boolean;
  submittingAs: "draft" | "sent" | null;
  draftSaveTarget: "draft" | "sent";
  onConfirmSend: () => void;
  onConfirmZeroSave: () => void;
}) {
  return (
    <>
      <Dialog open={sendConfirmOpen} onOpenChange={onSendConfirmOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send proposal to client?</DialogTitle>
            <DialogDescription>
              Review the client details and milestone schedule before publishing the approval
              portal.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Client</span>
              <span className="font-medium text-zinc-950">{clientName.trim() || "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Client email</span>
              <span className="font-medium text-zinc-950">
                {clientEmail.trim() || "Not set (share link manually)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-2">
              <span className="text-zinc-500">Proposal total</span>
              <span className="tabular font-semibold text-zinc-950">
                {formatCurrency(totalAmount, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">
                Milestone sum ({pluralize(milestoneCount, "milestone")})
              </span>
              <span className="tabular font-semibold text-zinc-950">
                {formatCurrency(totalAmount, currency)}
              </span>
            </div>
          </div>

          {totalAmount <= 0 && (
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
              onClick={() => onSendConfirmOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={isPending} onClick={onConfirmSend}>
              {isPending && submittingAs === "sent" ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Send className="size-3.5" />
                  {totalAmount <= 0 ? "Confirm & Send ($0)" : "Confirm & Send"}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={zeroTotalSaveOpen} onOpenChange={onZeroTotalSaveOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              Save proposal with {formatCurrency(0, currency)} total?
            </DialogTitle>
            <DialogDescription>
              The payment milestones currently sum to {formatCurrency(0, currency)}. Review your
              milestone amounts or confirm if a zero-fee proposal is intentional.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => onZeroTotalSaveOpenChange(false)}
            >
              Review milestones
            </Button>
            <Button type="button" disabled={isPending} onClick={onConfirmZeroSave}>
              {isPending && submittingAs === draftSaveTarget ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save anyway"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingNavHref !== null}
        onOpenChange={(open) => {
          if (!open) onClearPendingNav();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              Leave without saving?
            </DialogTitle>
            <DialogDescription>
              You have unsaved changes to this proposal. If you leave now, your edits will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClearPendingNav}>
              Stay on page
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (pendingNavHref) onDiscardNavigation(pendingNavHref);
              }}
            >
              Discard changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
