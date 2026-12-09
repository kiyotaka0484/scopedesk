"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { resetDemoWorkspaceAction } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";

export function ResetDemoButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleReset() {
    startTransition(async () => {
      const res = await resetDemoWorkspaceAction();
      if (res.ok) {
        router.refresh();
        toast.success("Demo workspace reset to initial sample projects.");
      } else {
        toast.error(res.error ?? "Could not reset demo workspace.");
      }
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={handleReset}
      className="h-8 text-xs"
    >
      <RotateCcw className={isPending ? "size-3.5 animate-spin" : "size-3.5"} />
      {isPending ? "Resetting..." : "Reset demo data"}
    </Button>
  );
}
