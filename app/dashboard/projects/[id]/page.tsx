import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Ban, Calendar, CheckCircle2, ShieldCheck } from "lucide-react";

import ProjectDetailLoading from "@/app/dashboard/projects/[id]/loading";
import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import {
  CreateChangeOrderDialog,
  DeleteChangeOrderButton,
  QuoteChangeOrderDialog,
} from "@/components/dashboard/change-order-controls";
import { DeliverableToggle } from "@/components/dashboard/deliverable-toggle";
import { MilestoneStatusControl } from "@/components/dashboard/milestone-status-control";
import { ProjectDetailHeader } from "@/components/dashboard/project-detail-header";
import { ChangeOrderStatusBadge } from "@/components/project/status-badge";
import { UnlockedProjectTabs } from "@/components/projects/unlocked-project-tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { canCreateActiveProject } from "@/lib/plans";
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
import { createClient, getCurrentProfile, getCurrentUser } from "@/lib/supabase/server";
import { SUPPORTED_CURRENCIES, uuidSchema, type SupportedCurrency } from "@/lib/validations";

export const metadata: Metadata = {
  title: "Project Details",
};

async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) redirect("/login");

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  if (!user) redirect("/login");

  const [{ data: project, error }, profile, { count: activeCount }, { data: auditEvents }] =
    await Promise.all([
      supabase
        .from("projects")
        .select("*, scope_items(*), milestones(*), change_orders(*)")
        .eq("id", parsedId.data)
        .eq("user_id", user.id)
        .maybeSingle(),
      getCurrentProfile(),
      supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .neq("status", "completed"),
      supabase
        .from("audit_events")
        .select("*")
        .eq("project_id", parsedId.data)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  if (error || !project) notFound();
  const planTier = profile?.plan_tier ?? "free";
  const isDemo = Boolean(profile?.is_demo);
  const atProjectLimit = !canCreateActiveProject(planTier, activeCount ?? 0);

  const deliverables = [...project.scope_items]
    .filter((s) => s.type === "deliverable")
    .sort((a, b) => a.sort_order - b.sort_order);
  const outOfScope = [...project.scope_items]
    .filter((s) => s.type === "out_of_scope")
    .sort((a, b) => a.sort_order - b.sort_order);
  const milestones = [...project.milestones].sort((a, b) => a.sort_order - b.sort_order);
  const changeOrders = [...project.change_orders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  const total = contractTotal(project.total_amount, changeOrders);
  const scheduledMilestoneTotal = milestoneSum(milestones);
  const paid = paidAmount(milestones);
  const unpaidMilestoneCount = milestones.filter((m) => m.status !== "paid").length;
  const extraDays = approvedExtraDays(changeOrders);
  const progress = deliverableProgress(project.scope_items);
  const isLocked = project.locked_at !== null;
  const isCompleted = project.status === "completed";
  const isApprovedActive = project.status === "approved";
  const deliverableGate = canToggleDeliverable(project.status);
  const milestonePaidGate = canSetMilestoneStatus(project.status, "paid");
  const changeOrderGate = canCreateProjectChangeOrder(project.status);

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
            {deliverables.length === 0 ? (
              <p className="text-sm text-zinc-500">No deliverables added.</p>
            ) : (
              deliverables.map((item) => (
                <DeliverableToggle
                  key={item.id}
                  itemId={item.id}
                  projectId={project.id}
                  title={item.title}
                  description={item.description}
                  isCompleted={item.is_completed}
                  disabled={!deliverableGate.ok}
                  disabledReason={deliverableGate.ok ? undefined : deliverableGate.error}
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
            {milestones.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No milestones scheduled.</p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {milestones.map((m) => (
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
                existingChangeOrderCount={changeOrders.length}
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
              const needsAgencyQuote =
                co.status === "pending" && co.requested_by === "client";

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
                        <DeleteChangeOrderButton
                          changeOrderId={co.id}
                          projectId={project.id}
                        />
                      )}
                    </div>
                  </div>

                  {needsAgencyQuote && isApprovedActive && (
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5">
                      <span className="text-xs text-zinc-600">
                        Client requested this addition — attach a fee &amp; timeline to publish.
                      </span>
                      <QuoteChangeOrderDialog
                        changeOrderId={co.id}
                        projectId={project.id}
                        title={co.title}
                        currency={project.currency}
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
      <ActivityTimeline events={auditEvents ?? []} />
    </div>
  );

  const editCurrency: SupportedCurrency = SUPPORTED_CURRENCIES.includes(
    project.currency as SupportedCurrency,
  )
    ? (project.currency as SupportedCurrency)
    : "USD";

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
        milestoneCount={milestones.length}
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
            deliverables: deliverables.map((d) => ({
              id: d.id,
              title: d.title,
              description: d.description ?? "",
            })),
            outOfScope: outOfScope.map((o) => ({
              id: o.id,
              title: o.title,
              description: o.description ?? "",
            })),
            milestones: milestones.map((m) => ({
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

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ProjectDetailLoading />}>
      <ProjectDetail params={params} />
    </Suspense>
  );
}
