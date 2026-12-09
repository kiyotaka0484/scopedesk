"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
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
import { markProjectDeleting, unmarkProjectDeleting } from "@/lib/optimistic-deletes";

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

  function handleDelete() {
    // 1. Mark deleted in the shared optimistic store immediately so both
    //    /dashboard (cards + KPI strip) and /dashboard/projects/[id] reflect
    //    the deleted state in the very same render frame.
    // 2. Navigate away immediately BEFORE dispatching the server action so
    //    Next.js route navigation isn't queued behind the delete round-trip.
    setOpen(false);
    markProjectDeleting(projectId);
    onOptimisticDelete?.();

    if (redirectToDashboard) {
      router.replace("/dashboard");
    }

    setTimeout(() => {
      void deleteProjectAction(projectId)
        .then((res) => {
          if (!res.ok) {
            unmarkProjectDeleting(projectId);
            toast.error(res.error ?? `Could not delete "${projectTitle}".`);
            router.refresh();
            return;
          }

          toast.success(`Deleted "${projectTitle}".`);
          router.refresh();
          onDeleted?.();
        })
        .catch(() => {
          unmarkProjectDeleting(projectId);
          toast.error(`Network error while deleting "${projectTitle}".`);
          router.refresh();
        });
    }, 0);
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        aria-label={`Delete ${projectTitle}`}
        title="Delete proposal"
        onClick={() => setOpen(true)}
        className={
          variant === "ghost"
            ? "text-zinc-500 hover:bg-red-50 hover:text-destructive"
            : undefined
        }
      >
        <Trash2 className="size-3.5" />
        {showLabel && <span>Delete</span>}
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
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete}>
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
