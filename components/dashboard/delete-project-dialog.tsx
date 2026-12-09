"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteProjectAction } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function DeleteProjectDialog({
  projectId,
  projectTitle,
  variant = "ghost",
  size = "icon-sm",
  showLabel = false,
  redirectToDashboard = false,
  onOptimisticDelete,
  onDeleted,
}: {
  projectId: string;
  projectTitle: string;
  variant?: "ghost" | "outline" | "destructive";
  size?: "sm" | "icon-sm" | "xs";
  showLabel?: boolean;
  redirectToDashboard?: boolean;
  onOptimisticDelete?: () => void;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    if (!redirectToDashboard) {
      setOpen(false);
    }
    startTransition(async () => {
      if (!redirectToDashboard) {
        onOptimisticDelete?.();
      }
      const res = await deleteProjectAction(projectId, { redirectToDashboard });
      if (!res.ok) {
        toast.error(res.error ?? "Could not delete proposal.");
        return;
      }
      setOpen(false);
      toast.success(`Deleted "${projectTitle}".`);
      router.refresh();
      onDeleted?.();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        aria-label={`Delete ${projectTitle}`}
        title="Delete proposal"
        disabled={isPending}
        onClick={() => setOpen(true)}
        className={
          variant === "ghost"
            ? "text-zinc-500 hover:bg-red-50 hover:text-destructive"
            : undefined
        }
      >
        {isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
        {showLabel && <span>{isPending ? "Deleting…" : "Delete"}</span>}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete proposal?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-medium text-zinc-900">{projectTitle}</span> along with its
              deliverables, out-of-scope exclusions, milestones, and change orders. This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleDelete}
            >
              {isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete permanently"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
