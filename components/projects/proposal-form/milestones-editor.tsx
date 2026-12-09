"use client";

import type { Dispatch, SetStateAction } from "react";
import { ArrowDown, ArrowUp, Lock, Plus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import {
  makeDraftRowKey,
  moveDraftItem,
  type MilestoneDraftRow,
} from "@/lib/proposal-form-helpers";
import type { FieldErrors, SupportedCurrency } from "@/lib/validations";

export function MilestonesEditor({
  milestones,
  setMilestones,
  totalAmount,
  currency,
  fieldErrors,
  clearFieldError,
}: {
  milestones: MilestoneDraftRow[];
  setMilestones: Dispatch<SetStateAction<MilestoneDraftRow[]>>;
  totalAmount: number;
  currency: SupportedCurrency;
  fieldErrors: FieldErrors;
  clearFieldError: (...keys: string[]) => void;
}) {
  return (
    <Card className="border-zinc-200/90 bg-white shadow-2xs">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold text-zinc-950">
              Payment Milestones
            </CardTitle>
            <CardDescription>
              The proposal total automatically sums all milestone amounts.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <span className="tabular text-sm font-semibold text-zinc-950">
              Total: {formatCurrency(totalAmount, currency)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                setMilestones((prev) => [
                  ...prev,
                  {
                    key: makeDraftRowKey("ms"),
                    title: "",
                    amount: "",
                    dueDate: "",
                  },
                ]);
                clearFieldError("milestones");
              }}
            >
              <Plus className="size-3" />
              Add milestone
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        {fieldErrors.milestones?.[0] && (
          <p className="text-xs font-medium text-destructive">{fieldErrors.milestones[0]}</p>
        )}
        {milestones.map((m, idx) => {
          const isPaid = m.status === "paid";
          const titleErr = fieldErrors[`milestones.${idx}.title`]?.[0];
          const amountErr = fieldErrors[`milestones.${idx}.amount`]?.[0];
          const dateErr = fieldErrors[`milestones.${idx}.dueDate`]?.[0];

          return (
            <div
              key={m.key}
              className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3"
            >
              <div className="grid gap-3 sm:grid-cols-[1fr_140px_160px_auto] sm:items-center">
                <div className="flex items-center gap-2">
                  <Input
                    data-field={idx === 0 ? "milestones" : `milestones.${idx}.title`}
                    value={m.title}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setMilestones((prev) =>
                        prev.map((row) => (row.key === m.key ? { ...row, title: nextVal } : row)),
                      );
                      clearFieldError("milestones", `milestones.${idx}.title`);
                    }}
                    placeholder={`Milestone #${idx + 1} (e.g. Kickoff deposit)`}
                    aria-invalid={Boolean(
                      titleErr || (idx === 0 && fieldErrors.milestones?.length && !amountErr),
                    )}
                    className="h-8 bg-white text-sm"
                  />
                  {isPaid && (
                    <Badge
                      variant="outline"
                      className="shrink-0 border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700"
                    >
                      <Lock className="size-2.5" />
                      Paid
                    </Badge>
                  )}
                </div>
                <Input
                  data-field={`milestones.${idx}.amount`}
                  type="number"
                  step="0.01"
                  min="0"
                  value={m.amount}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setMilestones((prev) =>
                      prev.map((row) => (row.key === m.key ? { ...row, amount: nextVal } : row)),
                    );
                    clearFieldError("milestones", `milestones.${idx}.amount`);
                  }}
                  placeholder="Amount"
                  aria-label="Milestone amount"
                  aria-invalid={Boolean(amountErr)}
                  className="tabular h-8 bg-white text-sm"
                />
                <Input
                  data-field={`milestones.${idx}.dueDate`}
                  type="date"
                  value={m.dueDate}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setMilestones((prev) =>
                      prev.map((row) => (row.key === m.key ? { ...row, dueDate: nextVal } : row)),
                    );
                    clearFieldError("milestones", `milestones.${idx}.dueDate`);
                  }}
                  aria-label="Milestone due date"
                  aria-invalid={Boolean(dateErr)}
                  className="h-8 bg-white text-xs"
                />
                <div className="flex items-center justify-end gap-1">
                  <span
                    title={idx === 0 ? "Already first milestone" : "Move milestone up"}
                    className={idx === 0 ? "inline-flex cursor-not-allowed" : "inline-flex"}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={idx === 0}
                      aria-label="Move milestone up"
                      onClick={() => setMilestones((prev) => moveDraftItem(prev, idx, -1))}
                    >
                      <ArrowUp className="size-3" />
                    </Button>
                  </span>
                  <span
                    title={
                      idx === milestones.length - 1
                        ? "Already last milestone"
                        : "Move milestone down"
                    }
                    className={
                      idx === milestones.length - 1
                        ? "inline-flex cursor-not-allowed"
                        : "inline-flex"
                    }
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={idx === milestones.length - 1}
                      aria-label="Move milestone down"
                      onClick={() => setMilestones((prev) => moveDraftItem(prev, idx, 1))}
                    >
                      <ArrowDown className="size-3" />
                    </Button>
                  </span>
                  <span
                    title={
                      isPaid
                        ? "Paid milestones cannot be removed"
                        : milestones.length <= 1
                          ? "At least one milestone is required"
                          : "Remove milestone"
                    }
                    className={isPaid ? "inline-flex cursor-not-allowed" : "inline-flex"}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={milestones.length <= 1 || isPaid}
                      aria-label="Remove milestone"
                      onClick={() => {
                        if (isPaid) return;
                        setMilestones((prev) => prev.filter((row) => row.key !== m.key));
                        clearFieldError(
                          "milestones",
                          `milestones.${idx}.title`,
                          `milestones.${idx}.amount`,
                          `milestones.${idx}.dueDate`,
                        );
                      }}
                    >
                      <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                    </Button>
                  </span>
                </div>
              </div>
              {(titleErr || amountErr || dateErr) && (
                <p className="text-xs text-destructive">{titleErr || amountErr || dateErr}</p>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
