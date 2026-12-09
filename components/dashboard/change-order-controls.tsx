"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  createChangeOrderAction,
  deleteChangeOrderAction,
  quoteChangeOrderAction,
} from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { canCreateChangeOrder } from "@/lib/plans";
import type { FieldErrors } from "@/lib/validations";
import type { PlanTier } from "@/types/database";

export function CreateChangeOrderDialog({
  projectId,
  currency,
  disabled,
  planTier = "free",
  existingChangeOrderCount = 0,
}: {
  projectId: string;
  currency: string;
  disabled?: boolean;
  planTier?: PlanTier;
  existingChangeOrderCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [addedAmount, setAddedAmount] = useState("500");
  const [addedDays, setAddedDays] = useState("3");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isPending, startTransition] = useTransition();

  const atLimit = !canCreateChangeOrder(planTier, existingChangeOrderCount);

  function handleOpen() {
    if (atLimit) {
      setUpgradeOpen(true);
      return;
    }
    setOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    startTransition(async () => {
      const res = await createChangeOrderAction({
        projectId,
        title,
        description,
        addedAmount: Number(addedAmount || 0),
        addedDays: Number(addedDays || 0),
      });

      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        if (res.code === "PLAN_LIMIT_CHANGE_ORDERS") {
          setOpen(false);
          setUpgradeOpen(true);
        }
        toast.error(res.error ?? "Could not create change order.");
        return;
      }

      setTitle("");
      setDescription("");
      setAddedAmount("500");
      setAddedDays("3");
      setOpen(false);
      toast.success("Change order created and sent to the client portal.");
    });
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        disabled={disabled}
        onClick={handleOpen}
        title={
          disabled
            ? "Change orders unlock after the client signs the proposal"
            : "Create a priced change order"
        }
      >
        <Plus className="size-3.5" />
        New Change Order
      </Button>

      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="change_orders"
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Priced Change Order</DialogTitle>
            <DialogDescription>
              Turn an out-of-scope request into a clear add-on. Your client can approve or decline
              it directly in their portal.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="co-title">Change order title</Label>
              <Input
                id="co-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Seasonal packaging label set"
                required
                minLength={3}
                aria-invalid={Boolean(fieldErrors.title)}
              />
              {fieldErrors.title?.[0] && (
                <p className="text-xs text-destructive">{fieldErrors.title[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="co-desc">Scope &amp; deliverables added</Label>
              <Textarea
                id="co-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Describe what is included in this addition..."
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="co-amount">Added fee ({currency})</Label>
                <Input
                  id="co-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={addedAmount}
                  onChange={(e) => setAddedAmount(e.target.value)}
                  required
                  className="tabular"
                />
                {fieldErrors.addedAmount?.[0] && (
                  <p className="text-xs text-destructive">{fieldErrors.addedAmount[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="co-days">Timeline impact (days)</Label>
                <Input
                  id="co-days"
                  type="number"
                  step="1"
                  min="0"
                  max="3650"
                  value={addedDays}
                  onChange={(e) => setAddedDays(e.target.value)}
                  required
                  className="tabular"
                />
                {fieldErrors.addedDays?.[0] && (
                  <p className="text-xs text-destructive">{fieldErrors.addedDays[0]}</p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="size-3.5" />
                    Send to Client Portal
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function QuoteChangeOrderDialog({
  changeOrderId,
  projectId,
  title,
  currency,
}: {
  changeOrderId: string;
  projectId: string;
  title: string;
  currency: string;
}) {
  const [open, setOpen] = useState(false);
  const [addedAmount, setAddedAmount] = useState("750");
  const [addedDays, setAddedDays] = useState("3");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await quoteChangeOrderAction({
        changeOrderId,
        projectId,
        addedAmount: Number(addedAmount || 0),
        addedDays: Number(addedDays || 0),
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not send quote.");
        return;
      }
      setOpen(false);
      toast.success("Quote attached. Client can now approve it in the portal.");
    });
  }

  return (
    <>
      <Button type="button" size="xs" onClick={() => setOpen(true)}>
        <Send className="size-3" />
        Send Quote
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Quote Client Request</DialogTitle>
            <DialogDescription>
              Set the added fee and timeline for{" "}
              <span className="font-medium text-zinc-900">{title}</span> so the client can
              approve it.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`quote-amt-${changeOrderId}`}>Quoted fee ({currency})</Label>
                <Input
                  id={`quote-amt-${changeOrderId}`}
                  type="number"
                  step="0.01"
                  min="0"
                  value={addedAmount}
                  onChange={(e) => setAddedAmount(e.target.value)}
                  required
                  className="tabular"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`quote-days-${changeOrderId}`}>Added days</Label>
                <Input
                  id={`quote-days-${changeOrderId}`}
                  type="number"
                  step="1"
                  min="0"
                  max="3650"
                  value={addedDays}
                  onChange={(e) => setAddedDays(e.target.value)}
                  required
                  className="tabular"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Publishing quote...
                  </>
                ) : (
                  "Publish Quote"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteChangeOrderButton({
  changeOrderId,
  projectId,
}: {
  changeOrderId: string;
  projectId: string;
}) {
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const res = await deleteChangeOrderAction(changeOrderId, projectId);
      if (!res.ok) {
        toast.error(res.error ?? "Could not delete change order.");
        return;
      }
      toast.success("Pending change order removed.");
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      disabled={isPending}
      aria-label="Delete pending change order"
      title="Delete pending change order"
      onClick={handleDelete}
      className="text-zinc-400 hover:bg-red-50 hover:text-destructive"
    >
      {isPending ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
    </Button>
  );
}
