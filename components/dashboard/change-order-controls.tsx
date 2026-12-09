"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2, Plus, RotateCcw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  createChangeOrderAction,
  deleteChangeOrderAction,
  quoteChangeOrderAction,
  reviseChangeOrderAction,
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
import { formatCurrency, pluralize } from "@/lib/format";
import { canAddOrQuoteChangeOrder } from "@/lib/plans";
import {
  createChangeOrderSchema,
  fieldErrorsFrom,
  quoteChangeOrderSchema,
  reviseChangeOrderSchema,
  type FieldErrors,
} from "@/lib/validations";
import type { ChangeOrderStatus, PlanTier } from "@/types/database";

export function CreateChangeOrderDialog({
  projectId,
  currency,
  disabled,
  disabledReason,
  planTier = "free",
  existingChangeOrders = [],
}: {
  projectId: string;
  currency: string;
  disabled?: boolean;
  disabledReason?: string;
  planTier?: PlanTier;
  existingChangeOrders?: ReadonlyArray<{ id?: string; status: ChangeOrderStatus }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [addedAmount, setAddedAmount] = useState("");
  const [addedDays, setAddedDays] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isPending, startTransition] = useTransition();

  const atLimit = !canAddOrQuoteChangeOrder(planTier, existingChangeOrders);

  function clearError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleOpen() {
    if (atLimit) {
      setUpgradeOpen(true);
      return;
    }
    setConfirmStep(false);
    setFieldErrors({});
    setOpen(true);
  }

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = createChangeOrderSchema.safeParse({
      projectId,
      title,
      description,
      addedAmount,
      addedDays,
    });

    if (!parsed.success) {
      setFieldErrors(fieldErrorsFrom(parsed.error));
      return;
    }

    setFieldErrors({});
    setConfirmStep(true);
  }

  function handleConfirmPublish() {
    startTransition(async () => {
      const res = await createChangeOrderAction({
        projectId,
        title,
        description,
        addedAmount,
        addedDays,
      });

      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        setConfirmStep(false);
        if (res.code === "PLAN_LIMIT_CHANGE_ORDERS") {
          setOpen(false);
          setUpgradeOpen(true);
        }
        toast.error(res.error ?? "Could not create change order.");
        return;
      }

      setTitle("");
      setDescription("");
      setAddedAmount("");
      setAddedDays("");
      setConfirmStep(false);
      setOpen(false);
      router.refresh();
      toast.success("Change order quote published to the client portal.");
    });
  }

  const previewAmount = Number(addedAmount);
  const previewDays = Number(addedDays);

  const buttonTooltip = disabled
    ? (disabledReason ?? "Change orders are unavailable for this project right now.")
    : atLimit
      ? "Free plan allows 1 non-declined change order per project — click to upgrade to Pro"
      : "Create a priced change order";

  return (
    <>
      <span
        title={buttonTooltip}
        className={disabled ? "inline-flex cursor-not-allowed" : "inline-flex"}
      >
        <Button
          type="button"
          size="sm"
          disabled={disabled}
          onClick={handleOpen}
        >
          <Plus className="size-3.5" />
          New Change Order
        </Button>
      </span>

      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="change_orders"
      />

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setConfirmStep(false);
            setFieldErrors({});
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {!confirmStep ? (
            <>
              <DialogHeader>
                <DialogTitle>Create Priced Change Order</DialogTitle>
                <DialogDescription>
                  Turn an out-of-scope request into a clear add-on. Your client can approve or
                  decline it directly in their portal.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleReviewSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="co-title">Change order title</Label>
                  <Input
                    id="co-title"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      clearError("title");
                    }}
                    placeholder="e.g. Seasonal packaging label set"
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
                    onChange={(e) => {
                      setDescription(e.target.value);
                      clearError("description");
                    }}
                    rows={3}
                    placeholder="Describe what is included in this addition..."
                    aria-invalid={Boolean(fieldErrors.description)}
                  />
                  {fieldErrors.description?.[0] && (
                    <p className="text-xs text-destructive">{fieldErrors.description[0]}</p>
                  )}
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
                      onChange={(e) => {
                        setAddedAmount(e.target.value);
                        clearError("addedAmount");
                      }}
                      placeholder="e.g. 750"
                      aria-invalid={Boolean(fieldErrors.addedAmount)}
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
                      onChange={(e) => {
                        setAddedDays(e.target.value);
                        clearError("addedDays");
                      }}
                      placeholder="e.g. 3 (or 0)"
                      aria-invalid={Boolean(fieldErrors.addedDays)}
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
                    <Send className="size-3.5" />
                    Review &amp; Publish Quote
                  </Button>
                </DialogFooter>
              </form>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Publish change-order quote?</DialogTitle>
                <DialogDescription>
                  Confirm the fee and timeline before publishing this quote to the client portal.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Change order</span>
                  <span className="font-medium text-zinc-950">{title.trim()}</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-2">
                  <span className="text-zinc-500">Added fee</span>
                  <span className="tabular font-semibold text-zinc-950">
                    +{formatCurrency(Number.isFinite(previewAmount) ? previewAmount : 0, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Timeline impact</span>
                  <span className="tabular font-semibold text-zinc-950">
                    +{pluralize(Number.isFinite(previewDays) ? previewDays : 0, "day")}
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setConfirmStep(false)}
                >
                  Back
                </Button>
                <Button type="button" disabled={isPending} onClick={handleConfirmPublish}>
                  {isPending ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Publishing…
                    </>
                  ) : (
                    <>
                      <Send className="size-3.5" />
                      Confirm &amp; Publish Quote
                    </>
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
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
  planTier = "free",
  existingChangeOrders = [],
}: {
  changeOrderId: string;
  projectId: string;
  title: string;
  currency: string;
  planTier?: PlanTier;
  existingChangeOrders?: ReadonlyArray<{ id?: string; status: ChangeOrderStatus }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [addedAmount, setAddedAmount] = useState("");
  const [addedDays, setAddedDays] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isPending, startTransition] = useTransition();

  const atLimit = !canAddOrQuoteChangeOrder(planTier, existingChangeOrders, {
    excludeId: changeOrderId,
  });

  function clearError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleOpen() {
    if (atLimit) {
      setUpgradeOpen(true);
      return;
    }
    setConfirmStep(false);
    setFieldErrors({});
    setOpen(true);
  }

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = quoteChangeOrderSchema.safeParse({
      changeOrderId,
      projectId,
      addedAmount,
      addedDays,
    });
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFrom(parsed.error));
      return;
    }
    setFieldErrors({});
    setConfirmStep(true);
  }

  function handleConfirmPublish() {
    startTransition(async () => {
      const res = await quoteChangeOrderAction({
        changeOrderId,
        projectId,
        addedAmount,
        addedDays,
      });
      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        setConfirmStep(false);
        if (res.code === "PLAN_LIMIT_CHANGE_ORDERS") {
          setOpen(false);
          setUpgradeOpen(true);
        }
        toast.error(res.error ?? "Could not send quote.");
        return;
      }
      setAddedAmount("");
      setAddedDays("");
      setConfirmStep(false);
      setOpen(false);
      router.refresh();
      toast.success("Quote published. Client can now approve it in the portal.");
    });
  }

  const previewAmount = Number(addedAmount);
  const previewDays = Number(addedDays);

  return (
    <>
      <Button
        type="button"
        size="xs"
        title={
          atLimit
            ? "Free plan allows 1 non-declined change order per project — click to upgrade to Pro"
            : "Send a priced quote to the client"
        }
        onClick={handleOpen}
      >
        <Send className="size-3" />
        Send Quote
      </Button>

      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="change_orders"
      />

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setConfirmStep(false);
            setFieldErrors({});
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          {!confirmStep ? (
            <>
              <DialogHeader>
                <DialogTitle>Quote Client Request</DialogTitle>
                <DialogDescription>
                  Set the added fee and timeline for{" "}
                  <span className="font-medium text-zinc-900">{title}</span> so the client can
                  approve it.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleReviewSubmit} noValidate className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`quote-amt-${changeOrderId}`}>Quoted fee ({currency})</Label>
                    <Input
                      id={`quote-amt-${changeOrderId}`}
                      type="number"
                      step="0.01"
                      min="0"
                      value={addedAmount}
                      onChange={(e) => {
                        setAddedAmount(e.target.value);
                        clearError("addedAmount");
                      }}
                      placeholder="e.g. 750"
                      aria-invalid={Boolean(fieldErrors.addedAmount)}
                      className="tabular"
                    />
                    {fieldErrors.addedAmount?.[0] && (
                      <p className="text-xs text-destructive">{fieldErrors.addedAmount[0]}</p>
                    )}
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
                      onChange={(e) => {
                        setAddedDays(e.target.value);
                        clearError("addedDays");
                      }}
                      placeholder="e.g. 3 (or 0)"
                      aria-invalid={Boolean(fieldErrors.addedDays)}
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
                    Review &amp; Publish Quote
                  </Button>
                </DialogFooter>
              </form>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Publish change-order quote?</DialogTitle>
                <DialogDescription>
                  Confirm the fee and timeline for{" "}
                  <span className="font-medium text-zinc-900">{title}</span> before publishing it to
                  the client portal.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Quoted fee</span>
                  <span className="tabular font-semibold text-zinc-950">
                    +{formatCurrency(Number.isFinite(previewAmount) ? previewAmount : 0, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Added days</span>
                  <span className="tabular font-semibold text-zinc-950">
                    +{pluralize(Number.isFinite(previewDays) ? previewDays : 0, "day")}
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setConfirmStep(false)}
                >
                  Back
                </Button>
                <Button type="button" disabled={isPending} onClick={handleConfirmPublish}>
                  {isPending ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Publishing…
                    </>
                  ) : (
                    "Confirm & Publish Quote"
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ReviseChangeOrderDialog({
  projectId,
  declinedOrder,
  currency,
  planTier = "free",
  existingChangeOrders = [],
}: {
  projectId: string;
  declinedOrder: {
    id: string;
    title: string;
    description: string | null;
    added_amount: number;
    added_days: number;
  };
  currency: string;
  planTier?: PlanTier;
  existingChangeOrders?: ReadonlyArray<{ id?: string; status: ChangeOrderStatus }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [title, setTitle] = useState(declinedOrder.title);
  const [description, setDescription] = useState(declinedOrder.description ?? "");
  const [addedAmount, setAddedAmount] = useState(String(declinedOrder.added_amount));
  const [addedDays, setAddedDays] = useState(String(declinedOrder.added_days));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isPending, startTransition] = useTransition();

  const atLimit = !canAddOrQuoteChangeOrder(planTier, existingChangeOrders);

  function clearError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleOpen() {
    if (atLimit) {
      setUpgradeOpen(true);
      return;
    }
    setTitle(declinedOrder.title);
    setDescription(declinedOrder.description ?? "");
    setAddedAmount(String(declinedOrder.added_amount));
    setAddedDays(String(declinedOrder.added_days));
    setConfirmStep(false);
    setFieldErrors({});
    setOpen(true);
  }

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = reviseChangeOrderSchema.safeParse({
      projectId,
      supersedesId: declinedOrder.id,
      title,
      description,
      addedAmount,
      addedDays,
    });
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFrom(parsed.error));
      return;
    }
    setFieldErrors({});
    setConfirmStep(true);
  }

  function handleConfirmPublish() {
    startTransition(async () => {
      const res = await reviseChangeOrderAction({
        projectId,
        supersedesId: declinedOrder.id,
        title,
        description,
        addedAmount,
        addedDays,
      });

      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        setConfirmStep(false);
        if (res.code === "PLAN_LIMIT_CHANGE_ORDERS") {
          setOpen(false);
          setUpgradeOpen(true);
        }
        toast.error(res.error ?? "Could not publish revised change order.");
        return;
      }

      setConfirmStep(false);
      setOpen(false);
      router.refresh();
      toast.success("Revised change order published to the client portal.");
    });
  }

  const previewAmount = Number(addedAmount);
  const previewDays = Number(addedDays);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="xs"
        title={
          atLimit
            ? "Free plan allows 1 non-declined change order per project — click to upgrade to Pro"
            : "Create a revised pending quote based on this declined change order"
        }
        onClick={handleOpen}
      >
        <RotateCcw className="size-3" />
        Revise and re-send
      </Button>

      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="change_orders"
      />

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setConfirmStep(false);
            setFieldErrors({});
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {!confirmStep ? (
            <>
              <DialogHeader>
                <DialogTitle>Revise &amp; Re-send Change Order</DialogTitle>
                <DialogDescription>
                  Adjust the scope, fee, or timeline to publish a fresh pending quote. The declined
                  change order stays in your project history.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleReviewSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor={`rev-title-${declinedOrder.id}`}>Change order title</Label>
                  <Input
                    id={`rev-title-${declinedOrder.id}`}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      clearError("title");
                    }}
                    aria-invalid={Boolean(fieldErrors.title)}
                  />
                  {fieldErrors.title?.[0] && (
                    <p className="text-xs text-destructive">{fieldErrors.title[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`rev-desc-${declinedOrder.id}`}>
                    Revised scope &amp; deliverables
                  </Label>
                  <Textarea
                    id={`rev-desc-${declinedOrder.id}`}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      clearError("description");
                    }}
                    rows={3}
                    aria-invalid={Boolean(fieldErrors.description)}
                  />
                  {fieldErrors.description?.[0] && (
                    <p className="text-xs text-destructive">{fieldErrors.description[0]}</p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`rev-amount-${declinedOrder.id}`}>
                      Revised fee ({currency})
                    </Label>
                    <Input
                      id={`rev-amount-${declinedOrder.id}`}
                      type="number"
                      step="0.01"
                      min="0"
                      value={addedAmount}
                      onChange={(e) => {
                        setAddedAmount(e.target.value);
                        clearError("addedAmount");
                      }}
                      aria-invalid={Boolean(fieldErrors.addedAmount)}
                      className="tabular"
                    />
                    {fieldErrors.addedAmount?.[0] && (
                      <p className="text-xs text-destructive">{fieldErrors.addedAmount[0]}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`rev-days-${declinedOrder.id}`}>Timeline impact (days)</Label>
                    <Input
                      id={`rev-days-${declinedOrder.id}`}
                      type="number"
                      step="1"
                      min="0"
                      max="3650"
                      value={addedDays}
                      onChange={(e) => {
                        setAddedDays(e.target.value);
                        clearError("addedDays");
                      }}
                      aria-invalid={Boolean(fieldErrors.addedDays)}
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
                    <Send className="size-3.5" />
                    Review Revised Quote
                  </Button>
                </DialogFooter>
              </form>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Publish revised change-order quote?</DialogTitle>
                <DialogDescription>
                  This creates a new pending quote linked to the declined order so your client can
                  approve or decline it in the portal.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Revised title</span>
                  <span className="font-medium text-zinc-950">{title.trim()}</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-2">
                  <span className="text-zinc-500">Revised fee</span>
                  <span className="tabular font-semibold text-zinc-950">
                    +{formatCurrency(Number.isFinite(previewAmount) ? previewAmount : 0, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">Timeline impact</span>
                  <span className="tabular font-semibold text-zinc-950">
                    +{pluralize(Number.isFinite(previewDays) ? previewDays : 0, "day")}
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setConfirmStep(false)}
                >
                  Back
                </Button>
                <Button type="button" disabled={isPending} onClick={handleConfirmPublish}>
                  {isPending ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Publishing…
                    </>
                  ) : (
                    <>
                      <Send className="size-3.5" />
                      Confirm &amp; Re-send
                    </>
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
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
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const res = await deleteChangeOrderAction(changeOrderId, projectId);
      if (!res.ok) {
        toast.error(res.error ?? "Could not delete change order.");
        return;
      }
      router.refresh();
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
