"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Ban, Calendar, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { toggleScopeItemAction, updateMilestoneStatusAction } from "@/app/dashboard/actions";
import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import {
  CreateChangeOrderDialog,
  DeleteChangeOrderButton,
  QuoteChangeOrderDialog,
  ReviseChangeOrderDialog,
} from "@/components/dashboard/change-order-controls";
import { DeliverableToggle } from "@/components/dashboard/deliverable-toggle";
import { MilestoneStatusControl } from "@/components/dashboard/milestone-status-control";
import { ProjectDetailHeader } from "@/components/dashboard/project-detail-header";
import { ChangeOrderStatusBadge } from "@/components/project/status-badge";
import { UnlockedProjectTabs } from "@/components/projects/unlocked-project-tabs";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { useOptimisticDeletedProjectIds } from "@/lib/optimistic-deletes";
import {
  canCreateProjectChangeOrder,
  canSetMilestoneStatus,
  canToggleDeliverable,
  COMPLETED_PROJECT_READONLY_REASON,
  UNSIGNED_MILESTONE_PAID_REASON,
} from "@/lib/project-rules";
import {
  approvedExtraDays,
  contractTotal,
  deliverableProgress,
  milestoneSum,
  paidAmount,
} from "@/lib/projects";
import type { SupportedCurrency } from "@/lib/validations";
import type {
  AuditEvent,
  ChangeOrder,
  Milestone,
  MilestoneStatus,
  PlanTier,
  Project,
  ScopeItem,
} from "@/types/database";

export function ProjectDetailWorkspace({
  project,
  deliverables,
  outOfScope,
  milestones,
  changeOrders,
  auditEvents,
  planTier,
  isDemo,
  atProjectLimit,
  editCurrency,
}: {
  project: Project;
  deliverables: ScopeItem[];
  outOfScope: ScopeItem[];
  milestones: Milestone[];
  changeOrders: ChangeOrder[];
  auditEvents: AuditEvent[];
  planTier: PlanTier;
  isDemo: boolean;
  atProjectLimit: boolean;
  editCurrency: SupportedCurrency;
}) {
  const router = useRouter();
  const deletedIds = useOptimisticDeletedProjectIds();

  // Keep /dashboard warm in Next's client router cache so optimistic deletes navigate immediately.
  useEffect(() => {
    router.prefetch("/dashboard");
  }, [router]);

  // Single-source-of-truth optimistic overrides for milestones & deliverables so
  // the row controls, "Paid to date" stat card, deliverables progress card, and
  // Mark Completed dialog summary always update in the exact same render frame.
  // Each override records the server value it started from; once server props
  // change away from `base`, the server value wins automatically with zero effects.
  const [milestoneOverrides, setMilestoneOverrides] = useState<
    Record<string, { value: MilestoneStatus; base: MilestoneStatus }>
  >({});
  const [pendingMilestones, setPendingMilestones] = useState<Record<string, boolean>>({});
  const [deliverableOverrides, setDeliverableOverrides] = useState<
    Record<string, { value: boolean; base: boolean }>
  >({});
  const [pendingDeliverables, setPendingDeliverables] = useState<Record<string, boolean>>({});

  const effectiveDeliverables = useMemo(
    () =>
      deliverables.map((d) => {
        const ov = deliverableOverrides[d.id];
        return ov && d.is_completed === ov.base ? { ...d, is_completed: ov.value } : d;
      }),
    [deliverables, deliverableOverrides],
  );

  const effectiveMilestones = useMemo(
    () =>
      milestones.map((m) => {
        const ov = milestoneOverrides[m.id];
        return ov && m.status === ov.base ? { ...m, status: ov.value } : m;
      }),
    [milestones, milestoneOverrides],
  );

  // Immediately replace the view once deleted so the user never sees a stale project page.
  if (deletedIds.has(project.id)) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white px-6 py-16 text-center shadow-2xs">
        <Loader2 className="size-6 animate-spin text-zinc-400" />
        <p className="mt-3 text-sm font-semibold text-zinc-900">
          Proposal deleted — returning to dashboard…
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Removing &ldquo;{project.title}&rdquo; from your workspace.
        </p>
        <Link
          href="/dashboard"
          className={buttonVariants({ variant: "outline", size: "sm", className: "mt-4" })}
        >
          <ArrowLeft className="size-3.5" />
          Back to Projects
        </Link>
      </div>
    );
  }

  const total = contractTotal(project.total_amount, changeOrders);
  const scheduledMilestoneTotal = milestoneSum(effectiveMilestones);
  const paid = paidAmount(effectiveMilestones);
  const unpaidMilestoneCount = effectiveMilestones.filter((m) => m.status !== "paid").length;
  const extraDays = approvedExtraDays(changeOrders);
  const progress = deliverableProgress(effectiveDeliverables);
  const isLocked = project.locked_at !== null;
  const isCompleted = project.status === "completed";
  const isApprovedActive = project.status === "approved";
  const deliverableGate = canToggleDeliverable(project.status);
  const milestonePaidGate = canSetMilestoneStatus(project.status, "paid");
  const changeOrderGate = canCreateProjectChangeOrder(project.status);

  const supersededDeclinedIds = new Set(
    changeOrders
      .filter((co) => co.supersedes_id !== null && co.status !== "rejected")
      .map((co) => co.supersedes_id!),
  );

  async function handleMilestoneStatusChange(milestoneId: string, nextStatus: MilestoneStatus) {
    const serverStatus = milestones.find((m) => m.id === milestoneId)?.status ?? "pending";
    setMilestoneOverrides((prev) => ({
      ...prev,
      [milestoneId]: { value: nextStatus, base: serverStatus },
    }));
    setPendingMilestones((prev) => ({ ...prev, [milestoneId]: true }));

    try {
      const res = await updateMilestoneStatusAction({
        milestoneId,
        projectId: project.id,
        status: nextStatus,
      });

      if (!res.ok) {
        setMilestoneOverrides((prev) => {
          const next = { ...prev };
          delete next[milestoneId];
          return next;
        });
        toast.error(res.error ?? "Could not update milestone status.");
        return;
      }

      toast.success(
        nextStatus === "paid" ? "Milestone marked as paid." : "Milestone status updated.",
      );
      router.refresh();
    } catch {
      setMilestoneOverrides((prev) => {
        const next = { ...prev };
        delete next[milestoneId];
        return next;
      });
      toast.error("Network error while updating milestone status.");
    } finally {
      setPendingMilestones((prev) => {
        const next = { ...prev };
        delete next[milestoneId];
        return next;
      });
    }
  }

  async function handleDeliverableToggle(itemId: string, nextCompleted: boolean) {
    const serverCompleted = deliverables.find((d) => d.id === itemId)?.is_completed ?? false;
    setDeliverableOverrides((prev) => ({
      ...prev,
      [itemId]: { value: nextCompleted, base: serverCompleted },
    }));
    setPendingDeliverables((prev) => ({ ...prev, [itemId]: true }));

    try {
      const fd = new FormData();
      fd.set("itemId", itemId);
      fd.set("projectId", project.id);
      fd.set("completed", String(nextCompleted));

      const res = await toggleScopeItemAction(fd);
      if (!res.ok) {
        setDeliverableOverrides((prev) => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
        toast.error(res.error ?? "Could not update deliverable.");
        return;
      }
      router.refresh();
    } catch {
      setDeliverableOverrides((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
      toast.error("Network error while updating deliverable.");
    } finally {
      setPendingDeliverables((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }
  }

  const trackingSections = (
    <div className="space-y-6">
      {/* Deliverables + Out of Scope */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardHeader className="border-b border-zinc-100 pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                <CheckCircle2 className="size-4 text-primary" />
                Deliverables
              </CardTitle>
              <span className="tabular text-xs font-medium text-zinc-500">
                {progress.done}/{progress.total} completed
              </span>
            </div>
            <CardDescription>
              {deliverableGate.ok
                ? "Toggle items as you deliver them; clients see live progress in their portal."
                : deliverableGate.error}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-4">
            {effectiveDeliverables.length === 0 ? (
              <p className="text-sm text-zinc-500">No deliverables added.</p>
            ) : (
              effectiveDeliverables.map((item) => (
                <DeliverableToggle
                  key={item.id}
                  itemId={item.id}
                  projectId={project.id}
                  title={item.title}
                  description={item.description}
                  isCompleted={item.is_completed}
                  disabled={!deliverableGate.ok}
                  disabledReason={deliverableGate.ok ? undefined : deliverableGate.error}
                  pending={Boolean(pendingDeliverables[item.id])}
                  onToggle={(checked) => void handleDeliverableToggle(item.id, checked)}
                />
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-amber-200/80 bg-amber-50/25 shadow-2xs">
          <CardHeader className="border-b border-amber-200/60 pb-4">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
              <ShieldCheck className="size-4 text-amber-600" />
              Out-of-Scope Shield
            </CardTitle>
            <CardDescription>
              Explicitly excluded work protected against unpaid scope creep.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {outOfScope.length === 0 ? (
              <p className="text-sm text-zinc-500">No exclusions recorded.</p>
            ) : (
              <ul className="space-y-3">
                {outOfScope.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-lg border border-amber-200/70 bg-white p-3"
                  >
                    <Ban className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    <div>
                      <p className="text-sm font-medium text-zinc-900">{item.title}</p>
                      {item.description && (
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Milestones + Change Orders */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardHeader className="border-b border-zinc-100 pb-4">
            <CardTitle className="text-base font-semibold text-zinc-950">
              Payment Milestones
            </CardTitle>
            <CardDescription>
              {isCompleted
                ? COMPLETED_PROJECT_READONLY_REASON
                : "Track milestone progress and mark invoices as paid."}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {effectiveMilestones.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No milestones scheduled.</p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {effectiveMilestones.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-zinc-900">{m.title}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                        <Calendar className="size-3" />
                        Due {formatDate(m.due_date)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="tabular text-sm font-semibold text-zinc-950">
                        {formatCurrency(m.amount, project.currency)}
                      </span>
                      <MilestoneStatusControl
                        milestoneId={m.id}
                        projectId={project.id}
                        status={m.status}
                        canEdit={!isCompleted}
                        canMarkPaid={milestonePaidGate.ok}
                        markPaidDisabledReason={
                          milestonePaidGate.ok
                            ? UNSIGNED_MILESTONE_PAID_REASON
                            : milestonePaidGate.error
                        }
                        readOnlyReason={COMPLETED_PROJECT_READONLY_REASON}
                        pending={Boolean(pendingMilestones[m.id])}
                        onStatusChange={(nextStatus) =>
                          void handleMilestoneStatusChange(m.id, nextStatus)
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardHeader className="border-b border-zinc-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold text-zinc-950">
                  Change Orders
                </CardTitle>
                <CardDescription>
                  Priced scope additions outside the locked contract.
                </CardDescription>
              </div>
              <CreateChangeOrderDialog
                projectId={project.id}
                currency={project.currency}
                disabled={!changeOrderGate.ok}
                disabledReason={changeOrderGate.ok ? undefined : changeOrderGate.error}
                planTier={planTier}
                existingChangeOrders={changeOrders}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {!isApprovedActive && changeOrders.length === 0 && (
              <p className="text-sm text-zinc-500">
                {project.status === "completed"
                  ? "This project is marked completed. Reopen it to add change orders."
                  : "Change orders unlock once the client signs and locks the base scope."}
              </p>
            )}

            {isApprovedActive && changeOrders.length === 0 && (
              <p className="text-sm text-zinc-500">
                No change orders yet. Use <strong>New Change Order</strong> when the client requests
                extra work.
              </p>
            )}

            {changeOrders.map((co) => {
              const needsAgencyQuote = co.status === "pending" && co.requested_by === "client";
              const isSuperseded = co.status === "rejected" && supersededDeclinedIds.has(co.id);
              const canRevise =
                co.status === "rejected" && isApprovedActive && !isSuperseded;

              return (
                <div
                  key={co.id}
                  className="rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-zinc-950">{co.title}</p>
                        <ChangeOrderStatusBadge
                          status={co.status}
                          awaitingQuote={needsAgencyQuote}
                        />
                        {co.supersedes_id && (
                          <Badge
                            variant="outline"
                            className="border-indigo-200 bg-indigo-50 text-[10px] font-medium text-indigo-700"
                          >
                            Revised quote
                          </Badge>
                        )}
                        {isSuperseded && (
                          <Badge
                            variant="outline"
                            className="border-zinc-200 bg-zinc-100 text-[10px] font-medium text-zinc-600"
                          >
                            Superseded
                          </Badge>
                        )}
                      </div>
                      {co.description && (
                        <p className="text-xs leading-relaxed text-zinc-600">{co.description}</p>
                      )}
                      <p className="text-[11px] text-zinc-400">
                        {co.requested_by === "client"
                          ? `Requested by ${co.requester_name || "client"}`
                          : "Agency quote"}{" "}
                        · {formatDateTime(co.created_at)}
                        {co.approved_by_name &&
                          ` · ${co.status === "approved" ? "Approved" : "Declined"} by ${co.approved_by_name}`}
                      </p>
                    </div>

                    <div className="flex items-start gap-2">
                      <div className="text-right">
                        <p className="tabular text-sm font-semibold text-zinc-950">
                          {needsAgencyQuote
                            ? "Needs quote"
                            : `+${formatCurrency(co.added_amount, project.currency)}`}
                        </p>
                        {co.added_days > 0 && (
                          <p className="tabular text-xs text-zinc-500">+{co.added_days}d</p>
                        )}
                      </div>

                      {co.status === "pending" && !isCompleted && (
                        <DeleteChangeOrderButton changeOrderId={co.id} projectId={project.id} />
                      )}
                    </div>
                  </div>

                  {needsAgencyQuote && isApprovedActive && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5">
                      <span className="text-xs text-zinc-600">
                        Client requested this addition — attach a fee &amp; timeline to publish.
                      </span>
                      <QuoteChangeOrderDialog
                        changeOrderId={co.id}
                        projectId={project.id}
                        title={co.title}
                        currency={project.currency}
                        planTier={planTier}
                        existingChangeOrders={changeOrders}
                      />
                    </div>
                  )}

                  {canRevise && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5">
                      <span className="text-xs text-zinc-600">
                        Declined by client — revise terms and re-send as a new pending quote.
                      </span>
                      <ReviseChangeOrderDialog
                        projectId={project.id}
                        declinedOrder={{
                          id: co.id,
                          title: co.title,
                          description: co.description,
                          added_amount: Number(co.added_amount),
                          added_days: co.added_days,
                        }}
                        currency={project.currency}
                        planTier={planTier}
                        existingChangeOrders={changeOrders}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Activity & Audit Trail */}
      <ActivityTimeline events={auditEvents} />
    </div>
  );

  return (
    <div className="space-y-6">
      <ProjectDetailHeader
        projectId={project.id}
        projectTitle={project.title}
        publicSlug={project.public_slug}
        status={project.status}
        clientName={project.client_name}
        clientEmail={project.client_email}
        summary={project.summary}
        currency={project.currency}
        baseTotal={Number(project.total_amount)}
        milestoneTotal={scheduledMilestoneTotal}
        milestoneCount={effectiveMilestones.length}
        contractTotalAmount={total}
        paidTotal={paid}
        deliverablesDone={progress.done}
        deliverablesTotal={progress.total}
        deliverablesPercent={progress.percent}
        unpaidMilestoneCount={unpaidMilestoneCount}
        atProjectLimit={atProjectLimit}
        lockedAt={project.locked_at}
        approvedByName={project.approved_by_name}
        approvedAt={project.approved_at}
        extraDays={extraDays}
      />

      {isLocked ? (
        trackingSections
      ) : (
        <UnlockedProjectTabs
          overview={trackingSections}
          isDemo={isDemo}
          initial={{
            id: project.id,
            title: project.title,
            clientName: project.client_name,
            clientEmail: project.client_email ?? "",
            summary: project.summary ?? "",
            currency: editCurrency,
            status: project.status === "sent" ? "sent" : "draft",
            deliverables: effectiveDeliverables.map((d) => ({
              id: d.id,
              title: d.title,
              description: d.description ?? "",
            })),
            outOfScope: outOfScope.map((o) => ({
              id: o.id,
              title: o.title,
              description: o.description ?? "",
            })),
            milestones: effectiveMilestones.map((m) => ({
              id: m.id,
              title: m.title,
              amount: Number(m.amount),
              dueDate: m.due_date ?? "",
              status: m.status,
            })),
          }}
        />
      )}
    </div>
  );
}
