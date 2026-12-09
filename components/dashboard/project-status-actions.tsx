"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CheckCircle2, FileEdit, Loader2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";

import { updateProjectStatusAction } from "@/app/dashboard/actions";
import { DeleteProjectDialog } from "@/components/dashboard/delete-project-dialog";
import { Button } from "@/components/ui/button";
import type { ProjectStatus } from "@/types/database";

export function ProjectStatusActions({
  projectId,
  projectTitle,
  status,
}: {
  projectId: string;
  projectTitle: string;
  status: ProjectStatus;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function transitionStatus(nextStatus: ProjectStatus, successMessage: string) {
    startTransition(async () => {
      const res = await updateProjectStatusAction({ projectId, status: nextStatus });
      if (!res.ok) {
        toast.error(res.error ?? "Could not update proposal status.");
        return;
      }
      toast.success(successMessage);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "draft" && (
        <Button
          type="button"
          size="sm"
          disabled={isPending}
          onClick={() =>
            transitionStatus("sent", "Proposal marked as Sent. Client portal link is live.")
          }
        >
          {isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
          Publish &amp; Mark as Sent
        </Button>
      )}

      {status === "sent" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() =>
            transitionStatus("draft", "Proposal moved back to Draft (portal link paused).")
          }
        >
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <FileEdit className="size-3.5" />
          )}
          Move to Draft
        </Button>
      )}

      {status === "approved" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => transitionStatus("completed", "Project marked as Completed.")}
          className="border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100"
        >
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="size-3.5" />
          )}
          Mark Completed
        </Button>
      )}

      {status === "completed" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => transitionStatus("approved", "Project reopened as Active & Locked.")}
        >
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <RotateCcw className="size-3.5" />
          )}
          Reopen Project
        </Button>
      )}

      <DeleteProjectDialog
        projectId={projectId}
        projectTitle={projectTitle}
        variant="outline"
        size="sm"
        showLabel
        onDeleted={() => router.push("/dashboard")}
      />
    </div>
  );
}
