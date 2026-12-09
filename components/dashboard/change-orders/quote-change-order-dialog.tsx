"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";

import { quoteChangeOrderAction } from "@/app/dashboard/actions";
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
import { canAddOrQuoteChangeOrder } from "@/lib/plans";
import {
  fieldErrorsFrom,
  quoteChangeOrderSchema,
  type FieldErrors,
} from "@/lib/validations";
import type { ChangeOrderStatus, PlanTier } from "@/types/database";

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

  return (
    <>
      <Button
        type="button"
        size="xs"
        title={atLimit ? FREE_CHANGE_ORDER_LIMIT_TOOLTIP : "Send a priced quote to the client"}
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
                <ChangeOrderPricingFields
                  amountId={`quote-amt-${changeOrderId}`}
                  daysId={`quote-days-${changeOrderId}`}
                  amountLabel={`Quoted fee (${currency})`}
                  daysLabel="Added days"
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

              <ChangeOrderConfirmSummary
                amountLabel="Quoted fee"
                daysLabel="Added days"
                addedAmount={addedAmount}
                addedDays={addedDays}
                currency={currency}
                confirmLabel="Confirm & Publish Quote"
                showConfirmIcon={false}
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
