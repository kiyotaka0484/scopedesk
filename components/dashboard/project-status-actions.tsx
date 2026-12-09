"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, Copy, FileEdit, Loader2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";

import {
  duplicateProjectAction,
  updateProjectStatusAction,
} from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { DeleteProjectDialog } from "@/components/dashboard/delete-project-dialog";
import { Button } from "@/components/ui/button";
import type { ProjectStatus } from "@/types/database";

export function ProjectStatusActions({
  projectId,
  projectTitle,
  publicSlug,
  status,
  atProjectLimit = false,
}: {
  projectId: string;
  projectTitle: string;
  publicSlug: string;
  status: ProjectStatus;
  atProjectLimit?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  async function copyPortalUrl(slug: string) {
    const url = `${window.location.origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Client portal link copied to clipboard.");
    } catch {
      toast.error("Could not copy link automatically.");
    }
  }

  function transitionStatus(nextStatus: ProjectStatus, successMessage: string) {
    startTransition(async () => {
      const res = await updateProjectStatusAction({ projectId, status: nextStatus });
      if (!res.ok) {
        if (res.code === "PLAN_LIMIT_PROJECTS") setUpgradeOpen(true);
        toast.error(res.error ?? "Could not update proposal status.");
        return;
      }

      if (nextStatus === "sent") {
        const slug = res.data?.publicSlug ?? publicSlug;
        if (res.data?.emailSent) {
          toast.success("Proposal emailed to client and portal link is live.");
        } else {
          toast.success(
            "Proposal marked as Sent. Share the client portal link directly:",
            {
              action: {
                label: "Copy link",
                onClick: () => void copyPortalUrl(slug),
              },
            },
          );
        }
        return;
      }

      toast.success(successMessage);
    });
  }

  function handleDuplicate() {
    if (atProjectLimit) {
      setUpgradeOpen(true);
      return;
    }

    startTransition(async () => {
      const res = await duplicateProjectAction(projectId);
      if (!res.ok) {
        if (res.code === "PLAN_LIMIT_PROJECTS") setUpgradeOpen(true);
        toast.error(res.error ?? "Could not duplicate proposal.");
        return;
      }

      toast.success("Proposal duplicated as a new draft.");
      if (res.id) {
        router.push(`/dashboard/projects/${res.id}`);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="projects"
      />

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
          Send to client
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

      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={handleDuplicate}
      >
        <Copy className="size-3.5" />
        Duplicate
      </Button>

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
