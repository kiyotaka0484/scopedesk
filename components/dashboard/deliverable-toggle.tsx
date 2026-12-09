"use client";

import { useOptimistic, useTransition } from "react";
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
}: {
  itemId: string;
  projectId: string;
  title: string;
  description: string | null;
  isCompleted: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [optimisticCompleted, setOptimisticCompleted] = useOptimistic(isCompleted);

  function handleToggle(checked: boolean) {
    startTransition(async () => {
      setOptimisticCompleted(checked);
      const fd = new FormData();
      fd.set("itemId", itemId);
      fd.set("projectId", projectId);
      fd.set("completed", String(checked));

      const res = await toggleScopeItemAction(fd);
      if (!res.ok) {
        toast.error(res.error ?? "Could not update deliverable.");
      }
    });
  }

  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200/80 bg-white p-3.5 transition-colors hover:bg-zinc-50/70",
        isPending && "opacity-75",
      )}
    >
      <Checkbox
        checked={optimisticCompleted}
        onCheckedChange={(checked) => handleToggle(Boolean(checked))}
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-sm font-medium transition-colors",
            optimisticCompleted ? "text-zinc-400 line-through" : "text-zinc-900",
          )}
        >
          {title}
        </p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{description}</p>
        )}
      </div>
    </label>
  );
}
