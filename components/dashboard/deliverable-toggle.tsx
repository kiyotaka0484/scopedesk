"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { toggleScopeItemAction } from "@/app/dashboard/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export function DeliverableToggle({
  itemId,
  projectId,
  title,
  description,
  isCompleted,
  disabled = false,
  disabledReason,
  pending: externalPending,
  onToggle,
}: {
  itemId: string;
  projectId: string;
  title: string;
  description: string | null;
  isCompleted: boolean;
  disabled?: boolean;
  disabledReason?: string;
  pending?: boolean;
  onToggle?: (nextCompleted: boolean) => void;
}) {
  const router = useRouter();
  const [internalPending, startTransition] = useTransition();
  const [internalOptimisticCompleted, setInternalOptimisticCompleted] = useOptimistic(isCompleted);

  const isControlled = typeof onToggle === "function";
  const isPending = isControlled ? Boolean(externalPending) : internalPending;
  const displayCompleted = isControlled ? isCompleted : internalOptimisticCompleted;

  function handleToggle(checked: boolean) {
    if (disabled) return;
    if (isControlled) {
      onToggle(checked);
      return;
    }

    startTransition(async () => {
      setInternalOptimisticCompleted(checked);
      const fd = new FormData();
      fd.set("itemId", itemId);
      fd.set("projectId", projectId);
      fd.set("completed", String(checked));

      const res = await toggleScopeItemAction(fd);
      if (!res.ok) {
        toast.error(res.error ?? "Could not update deliverable.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <label
      title={disabled ? disabledReason : undefined}
      className={cn(
        "flex items-start gap-3 rounded-lg border border-zinc-200/80 bg-white p-3.5 transition-colors",
        disabled
          ? "cursor-not-allowed bg-zinc-50/60 opacity-75"
          : "cursor-pointer hover:bg-zinc-50/70",
        isPending && "opacity-75",
      )}
    >
      <Checkbox
        checked={displayCompleted}
        disabled={disabled || isPending}
        aria-disabled={disabled}
        onCheckedChange={(checked) => handleToggle(Boolean(checked))}
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-sm font-medium transition-colors",
            displayCompleted ? "text-zinc-400 line-through" : "text-zinc-900",
          )}
        >
          {title}
        </p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{description}</p>
        )}
      </div>
      {isPending && (
        <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin text-zinc-400" aria-hidden="true" />
      )}
    </label>
  );
}
