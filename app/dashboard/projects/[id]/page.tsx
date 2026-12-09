import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Calendar,
  CheckCircle2,
  Lock,
  ShieldCheck,
} from "lucide-react";

import DashboardLoading from "@/app/dashboard/loading";
import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import {
  CreateChangeOrderDialog,
  DeleteChangeOrderButton,
  QuoteChangeOrderDialog,
} from "@/components/dashboard/change-order-controls";
import { CopyLinkButton } from "@/components/dashboard/copy-link-button";
import { DeliverableToggle } from "@/components/dashboard/deliverable-toggle";
import { MilestoneStatusControl } from "@/components/dashboard/milestone-status-control";
import { ProjectStatusActions } from "@/components/dashboard/project-status-actions";
import {
  ChangeOrderStatusBadge,
  ProjectStatusBadge,
} from "@/components/project/status-badge";
import { UnlockedProjectTabs } from "@/components/projects/unlocked-project-tabs";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { canCreateActiveProject } from "@/lib/plans";
import { approvedExtraDays, contractTotal, deliverableProgress, paidAmount } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import { SUPPORTED_CURRENCIES, uuidSchema, type SupportedCurrency } from "@/lib/validations";

export const metadata: Metadata = {
  title: "Project Details",
};

async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) redirect("/login");

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [{ data: project, error }, { data: profile }, { count: activeCount }, { data: auditEvents }] =
    await Promise.all([
      supabase
        .from("projects")
        .select("*, scope_items(*), milestones(*), change_orders(*)")
        .eq("id", parsedId.data)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase.from("profiles").select("plan_tier").eq("id", user.id).maybeSingle(),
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
  const paid = paidAmount(milestones);
  const extraDays = approvedExtraDays(changeOrders);
  const progress = deliverableProgress(project.scope_items);
  const isPublic = project.status !== "draft";
  const isLocked = project.locked_at !== null;
  const isApprovedActive = project.status === "approved";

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
              Toggle items as you deliver them; clients see live progress in their portal.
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
              Track milestone progress and mark invoices as paid.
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
                        canEdit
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
                disabled={!isApprovedActive}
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
                        · {formatDate(co.created_at)}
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

                      {co.status === "pending" && (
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
      {/* Top breadcrumb & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950"
        >
          <ArrowLeft className="size-4" />
          Back to dashboard
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {isPublic && (
            <>
              <CopyLinkButton slug={project.public_slug} label="Copy client link" />
              <Link
                href={`/p/${project.public_slug}`}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Open client portal
                <ArrowUpRight className="size-3.5" />
              </Link>
            </>
          )}
          <ProjectStatusActions
            projectId={project.id}
            projectTitle={project.title}
            publicSlug={project.public_slug}
            status={project.status}
            atProjectLimit={atProjectLimit}
          />
        </div>
      </div>

      {/* Project Summary */}
      <Card className="border-zinc-200/90 bg-white shadow-2xs">
        <CardContent className="p-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
                  {project.title}
                </h1>
                <ProjectStatusBadge status={project.status} />
              </div>

              <p className="text-sm text-zinc-600">
                Client: <span className="font-medium text-zinc-900">{project.client_name}</span>
                {project.client_email && (
                  <span className="text-zinc-400"> · {project.client_email}</span>
                )}
              </p>

              {project.summary && (
                <p className="max-w-2xl pt-1 text-sm leading-relaxed text-zinc-600">
                  {project.summary}
                </p>
              )}
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:w-auto">
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-zinc-500">Contract total</p>
                <p className="tabular mt-0.5 text-lg font-semibold text-zinc-950">
                  {formatCurrency(total, project.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-zinc-500">Paid to date</p>
                <p className="tabular mt-0.5 text-lg font-semibold text-emerald-700">
                  {formatCurrency(paid, project.currency)}
                </p>
              </div>
              <div className="col-span-2 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 sm:col-span-1">
                <p className="text-[11px] font-medium text-zinc-500">Completion</p>
                <p className="tabular mt-0.5 text-lg font-semibold text-zinc-950">
                  {progress.percent}%
                </p>
              </div>
            </div>
          </div>

          {project.locked_at && project.approved_by_name && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <Lock className="size-3.5 shrink-0 text-emerald-700" />
                <span>
                  Signed &amp; locked by{" "}
                  <strong className="font-semibold">{project.approved_by_name}</strong> on{" "}
                  {formatDateTime(project.approved_at)}. Base scope is frozen.
                </span>
              </div>
              {extraDays > 0 && (
                <span className="tabular font-medium">+{extraDays} days via change orders</span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {isLocked ? (
        trackingSections
      ) : (
        <UnlockedProjectTabs
          overview={trackingSections}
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
    <Suspense fallback={<DashboardLoading />}>
      <ProjectDetail params={params} />
    </Suspense>
  );
}
