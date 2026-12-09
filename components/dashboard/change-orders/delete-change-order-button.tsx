"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteChangeOrderAction } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";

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
