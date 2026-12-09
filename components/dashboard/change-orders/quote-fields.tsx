"use client";

import { Loader2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency, pluralize } from "@/lib/format";
import type { FieldErrors } from "@/lib/validations";

export const FREE_CHANGE_ORDER_LIMIT_TOOLTIP =
  "Free plan allows 1 non-declined change order per project — click to upgrade to Pro";

export function safePreviewNumber(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ChangeOrderPricingFields({
  amountId,
  daysId,
  amountLabel,
  daysLabel = "Timeline impact (days)",
  addedAmount,
  addedDays,
  fieldErrors,
  onAmountChange,
  onDaysChange,
  amountPlaceholder = "e.g. 750",
  daysPlaceholder = "e.g. 3 (or 0)",
}: {
  amountId: string;
  daysId: string;
  amountLabel: string;
  daysLabel?: string;
  addedAmount: string;
  addedDays: string;
  fieldErrors: FieldErrors;
  onAmountChange: (value: string) => void;
  onDaysChange: (value: string) => void;
  amountPlaceholder?: string;
  daysPlaceholder?: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor={amountId}>{amountLabel}</Label>
        <Input
          id={amountId}
          type="number"
          step="0.01"
          min="0"
          value={addedAmount}
          onChange={(e) => onAmountChange(e.target.value)}
          placeholder={amountPlaceholder}
          aria-invalid={Boolean(fieldErrors.addedAmount)}
          className="tabular"
        />
        {fieldErrors.addedAmount?.[0] && (
          <p className="text-xs text-destructive">{fieldErrors.addedAmount[0]}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={daysId}>{daysLabel}</Label>
        <Input
          id={daysId}
          type="number"
          step="1"
          min="0"
          max="3650"
          value={addedDays}
          onChange={(e) => onDaysChange(e.target.value)}
          placeholder={daysPlaceholder}
          aria-invalid={Boolean(fieldErrors.addedDays)}
          className="tabular"
        />
        {fieldErrors.addedDays?.[0] && (
          <p className="text-xs text-destructive">{fieldErrors.addedDays[0]}</p>
        )}
      </div>
    </div>
  );
}

export function ChangeOrderConfirmSummary({
  titleRow,
  amountLabel,
  daysLabel,
  addedAmount,
  addedDays,
  currency,
  confirmLabel,
  showConfirmIcon = true,
  isPending,
  onBack,
  onConfirm,
}: {
  titleRow?: { label: string; value: string };
  amountLabel: string;
  daysLabel: string;
  addedAmount: string;
  addedDays: string;
  currency: string;
  confirmLabel: string;
  showConfirmIcon?: boolean;
  isPending: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const previewAmount = safePreviewNumber(addedAmount);
  const previewDays = safePreviewNumber(addedDays);

  return (
    <>
      <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
        {titleRow && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">{titleRow.label}</span>
            <span className="font-medium text-zinc-950">{titleRow.value}</span>
          </div>
        )}
        <div
          className={`flex items-center justify-between gap-2 ${
            titleRow ? "border-t border-zinc-200/80 pt-2" : ""
          }`}
        >
          <span className="text-zinc-500">{amountLabel}</span>
          <span className="tabular font-semibold text-zinc-950">
            +{formatCurrency(previewAmount, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-zinc-500">{daysLabel}</span>
          <span className="tabular font-semibold text-zinc-950">
            +{pluralize(previewDays, "day")}
          </span>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" disabled={isPending} onClick={onBack}>
          Back
        </Button>
        <Button type="button" disabled={isPending} onClick={onConfirm}>
          {isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Publishing…
            </>
          ) : (
            <>
              {showConfirmIcon && <Send className="size-3.5" />}
              {confirmLabel}
            </>
          )}
        </Button>
      </DialogFooter>
    </>
  );
}
