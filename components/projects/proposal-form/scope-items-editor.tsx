"use client";

import type { Dispatch, SetStateAction } from "react";
import { ArrowDown, ArrowUp, Ban, CheckCircle2, Plus, ShieldCheck, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  makeDraftRowKey,
  moveDraftItem,
  type ScopeDraftRow,
} from "@/lib/proposal-form-helpers";
import type { FieldErrors } from "@/lib/validations";

const VARIANT_CONFIG = {
  deliverables: {
    fieldKey: "deliverables",
    keyPrefix: "del",
    title: "Deliverables (In-Scope)",
    description: "Concrete deliverables included in the base fee.",
    addLabel: "Add item",
    itemNoun: "deliverable",
    titlePlaceholder: (idx: number) => `Deliverable #${idx + 1}`,
    descPlaceholder: "Optional boundary or acceptance detail...",
    minItems: 1,
    cardClassName: "border-zinc-200/90 bg-white shadow-2xs",
    headerClassName: "border-b border-zinc-100 pb-4",
    rowClassName: "space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3",
    inputBgClassName: "bg-white",
    emptyText: "",
  },
  outOfScope: {
    fieldKey: "outOfScope",
    keyPrefix: "oos",
    title: "Scope-Creep Shield (Out-of-Scope)",
    description: "Explicitly excluded work. Clients confirm these boundaries before signing.",
    addLabel: "Add exclusion",
    itemNoun: "exclusion",
    titlePlaceholder: (idx: number) => `Exclusion #${idx + 1} (e.g. Copywriting or paid ads)`,
    descPlaceholder: "Optional note (e.g. Quoted separately via change order)",
    minItems: 0,
    cardClassName: "border-amber-200/80 bg-amber-50/25 shadow-2xs",
    headerClassName: "border-b border-amber-200/60 pb-4",
    rowClassName: "space-y-2 rounded-lg border border-amber-200/70 bg-white p-3",
    inputBgClassName: "",
    emptyText: "No exclusions yet. Add items to protect against unpaid scope creep.",
  },
} as const;

export function ScopeItemsEditor({
  variant,
  items,
  setItems,
  fieldErrors,
  clearFieldError,
}: {
  variant: "deliverables" | "outOfScope";
  items: ScopeDraftRow[];
  setItems: Dispatch<SetStateAction<ScopeDraftRow[]>>;
  fieldErrors: FieldErrors;
  clearFieldError: (...keys: string[]) => void;
}) {
  const cfg = VARIANT_CONFIG[variant];
  const groupError = fieldErrors[cfg.fieldKey]?.[0];

  return (
    <Card className={cfg.cardClassName}>
      <CardHeader className={cfg.headerClassName}>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
            {variant === "deliverables" ? (
              <CheckCircle2 className="size-4 text-primary" />
            ) : (
              <ShieldCheck className="size-4 text-amber-600" />
            )}
            {cfg.title}
          </CardTitle>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setItems((prev) => [
                ...prev,
                { key: makeDraftRowKey(cfg.keyPrefix), title: "", description: "" },
              ]);
              clearFieldError(cfg.fieldKey);
            }}
          >
            <Plus className="size-3" />
            {cfg.addLabel}
          </Button>
        </div>
        <CardDescription>{cfg.description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        {groupError && <p className="text-xs font-medium text-destructive">{groupError}</p>}

        {items.length === 0 ? (
          <p className="text-xs text-zinc-500">{cfg.emptyText}</p>
        ) : (
          items.map((item, idx) => {
            const titleErr = fieldErrors[`${cfg.fieldKey}.${idx}.title`]?.[0];
            const descErr = fieldErrors[`${cfg.fieldKey}.${idx}.description`]?.[0];
            const cannotRemove = cfg.minItems > 0 && items.length <= cfg.minItems;

            return (
              <div key={item.key} className={cfg.rowClassName}>
                <div className="flex items-center gap-2">
                  {variant === "outOfScope" && <Ban className="size-3.5 shrink-0 text-amber-600" />}
                  <Input
                    data-field={
                      variant === "deliverables" && idx === 0
                        ? cfg.fieldKey
                        : `${cfg.fieldKey}.${idx}.title`
                    }
                    value={item.title}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setItems((prev) =>
                        prev.map((row) =>
                          row.key === item.key ? { ...row, title: nextVal } : row,
                        ),
                      );
                      clearFieldError(cfg.fieldKey, `${cfg.fieldKey}.${idx}.title`);
                    }}
                    placeholder={cfg.titlePlaceholder(idx)}
                    aria-invalid={Boolean(
                      titleErr || (variant === "deliverables" && idx === 0 && Boolean(groupError)),
                    )}
                    className={`h-8 text-sm ${cfg.inputBgClassName}`}
                  />
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      title={idx === 0 ? `Already first ${cfg.itemNoun}` : `Move ${cfg.itemNoun} up`}
                      className={idx === 0 ? "inline-flex cursor-not-allowed" : "inline-flex"}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === 0}
                        aria-label={`Move ${cfg.itemNoun} up`}
                        onClick={() => setItems((prev) => moveDraftItem(prev, idx, -1))}
                      >
                        <ArrowUp className="size-3" />
                      </Button>
                    </span>
                    <span
                      title={
                        idx === items.length - 1
                          ? `Already last ${cfg.itemNoun}`
                          : `Move ${cfg.itemNoun} down`
                      }
                      className={
                        idx === items.length - 1
                          ? "inline-flex cursor-not-allowed"
                          : "inline-flex"
                      }
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === items.length - 1}
                        aria-label={`Move ${cfg.itemNoun} down`}
                        onClick={() => setItems((prev) => moveDraftItem(prev, idx, 1))}
                      >
                        <ArrowDown className="size-3" />
                      </Button>
                    </span>
                    <span
                      title={
                        cannotRemove
                          ? `At least one ${cfg.itemNoun} is required`
                          : `Remove ${cfg.itemNoun}`
                      }
                      className={cannotRemove ? "inline-flex cursor-not-allowed" : "inline-flex"}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={cannotRemove}
                        aria-label={`Remove ${cfg.itemNoun}`}
                        onClick={() => {
                          setItems((prev) => prev.filter((row) => row.key !== item.key));
                          clearFieldError(cfg.fieldKey, `${cfg.fieldKey}.${idx}.title`);
                        }}
                      >
                        <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                      </Button>
                    </span>
                  </div>
                </div>
                {titleErr && <p className="text-xs text-destructive">{titleErr}</p>}
                <Input
                  data-field={`${cfg.fieldKey}.${idx}.description`}
                  value={item.description}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setItems((prev) =>
                      prev.map((row) =>
                        row.key === item.key ? { ...row, description: nextVal } : row,
                      ),
                    );
                    clearFieldError(cfg.fieldKey, `${cfg.fieldKey}.${idx}.description`);
                  }}
                  placeholder={cfg.descPlaceholder}
                  aria-invalid={Boolean(descErr)}
                  className={`h-7 text-xs text-zinc-600 ${cfg.inputBgClassName}`}
                />
                {descErr && <p className="text-xs text-destructive">{descErr}</p>}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
