"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, Send } from "lucide-react";
import { toast } from "sonner";

import { createChangeOrderAction } from "@/app/dashboard/actions";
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
  createChangeOrderSchema,
  fieldErrorsFrom,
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

  const buttonTooltip = disabled
    ? (disabledReason ?? "Change orders are unavailable for this project right now.")
    : atLimit
      ? FREE_CHANGE_ORDER_LIMIT_TOOLTIP
      : "Create a priced change order";

  return (
    <>
      <span
        title={buttonTooltip}
        className={disabled ? "inline-flex cursor-not-allowed" : "inline-flex"}
      >
        <Button type="button" size="sm" disabled={disabled} onClick={handleOpen}>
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

                <ChangeOrderPricingFields
                  amountId="co-amount"
                  daysId="co-days"
                  amountLabel={`Added fee (${currency})`}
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

              <ChangeOrderConfirmSummary
                titleRow={{ label: "Change order", value: title.trim() }}
                amountLabel="Added fee"
                daysLabel="Timeline impact"
                addedAmount={addedAmount}
                addedDays={addedDays}
                currency={currency}
                confirmLabel="Confirm & Publish Quote"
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
