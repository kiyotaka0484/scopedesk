"use client";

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
  onDeleted,
}: {
  projectId: string;
  projectTitle: string;
  variant?: "ghost" | "outline" | "destructive";
  size?: "sm" | "icon-sm" | "xs";
  showLabel?: boolean;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const res = await deleteProjectAction(projectId);
      if (!res.ok) {
        toast.error(res.error ?? "Could not delete proposal.");
        return;
      }
      setOpen(false);
      toast.success(`Deleted "${projectTitle}".`);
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
