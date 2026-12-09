"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";

import { reviseChangeOrderAction } from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import {
  ChangeOrderConfirmSummary,
  ChangeOrderPricingFields,
  FREE_CHANGE_ORDER_LIMIT_TOOLTIP,
} from "@/components/dashboard/change-orders/quote-fields";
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
import { canAddOrQuoteChangeOrder } from "@/lib/plans";
import {
  fieldErrorsFrom,
  reviseChangeOrderSchema,
  type FieldErrors,
} from "@/lib/validations";
import type { ChangeOrderStatus, PlanTier } from "@/types/database";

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

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="xs"
        title={
          atLimit
            ? FREE_CHANGE_ORDER_LIMIT_TOOLTIP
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

                <ChangeOrderPricingFields
                  amountId={`rev-amount-${declinedOrder.id}`}
                  daysId={`rev-days-${declinedOrder.id}`}
                  amountLabel={`Revised fee (${currency})`}
                  addedAmount={addedAmount}
                  addedDays={addedDays}
                  fieldErrors={fieldErrors}
                  onAmountChange={(value) => {
                    setAddedAmount(value);
                    clearError("addedAmount");
                  }}
                  onDaysChange={(value) => {
                    setAddedDays(value);
                    clearError("addedDays");
                  }}
                />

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

              <ChangeOrderConfirmSummary
                titleRow={{ label: "Revised title", value: title.trim() }}
                amountLabel="Revised fee"
                daysLabel="Timeline impact"
                addedAmount={addedAmount}
                addedDays={addedDays}
                currency={currency}
                confirmLabel="Confirm & Re-send"
                isPending={isPending}
                onBack={() => setConfirmStep(false)}
                onConfirm={handleConfirmPublish}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
