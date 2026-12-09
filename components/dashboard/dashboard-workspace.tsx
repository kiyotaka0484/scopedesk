"use client";

import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderKanban,
  Lock,
  Sparkles,
} from "lucide-react";

import { NewProposalButton } from "@/components/dashboard/new-proposal-button";
import {
  ProjectsList,
  type ProjectWithRelations,
} from "@/components/dashboard/projects-list";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, pluralize } from "@/lib/format";
import { useOptimisticDeletedProjectIds } from "@/lib/optimistic-deletes";
import {
  canCreateActiveProject,
  FREE_MAX_ACTIVE_PROJECTS,
  isProPlan,
} from "@/lib/plans";
import { contractTotal } from "@/lib/projects";
import type { PlanTier } from "@/types/database";

/**
 * Single-source-of-truth client wrapper for `/dashboard` so KPI stat cards,
 * active-project allowance badge, and the projects list all react in the exact
 * same render frame when a project is optimistically deleted.
 */
export function DashboardWorkspace({
  projects,
  agencyName,
  defaultCurrency,
  planTier,
  isDemo,
}: {
  projects: ProjectWithRelations[];
  agencyName: string;
  defaultCurrency: string;
  planTier: PlanTier;
  isDemo: boolean;
}) {
  const deletedIds = useOptimisticDeletedProjectIds();
  const visibleProjects = projects.filter((p) => !deletedIds.has(p.id));

  const awaitingSignatureProject = visibleProjects.find((p) => p.status === "sent") ?? null;
  const clientViewProject =
    awaitingSignatureProject ?? visibleProjects.find((p) => p.status !== "draft") ?? null;

  const activeProjects = visibleProjects.filter((p) => p.status !== "completed");
  const atProjectLimit = !canCreateActiveProject(planTier, activeProjects.length);
  const draftCount = visibleProjects.filter((p) => p.status === "draft").length;
  const sentCount = visibleProjects.filter((p) => p.status === "sent").length;
  const approvedList = visibleProjects.filter(
    (p) => p.status === "approved" || p.status === "completed",
  );
  const approvedOnlyCount = visibleProjects.filter((p) => p.status === "approved").length;
  const completedCount = visibleProjects.filter((p) => p.status === "completed").length;

  const lockedScopeValue = approvedList.reduce(
    (sum, p) => sum + contractTotal(p.total_amount, p.change_orders),
    0,
  );

  const pendingChangeOrderList = visibleProjects.flatMap((p) =>
    p.change_orders.filter((co) => co.status === "pending"),
  );
  const pendingChangeOrdersValue = pendingChangeOrderList.reduce(
    (sum, co) => sum + Number(co.added_amount),
    0,
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">{agencyName}</h1>
            <Badge
              variant="outline"
              className="border-indigo-200 bg-indigo-50 text-[11px] font-medium text-indigo-700 capitalize"
            >
              {planTier} plan
            </Badge>
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            Track proposals, locked scope value, milestone payments, and change orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isProPlan(planTier) && (
            <Link
              href="/dashboard/billing"
              className="tabular inline-flex h-7 items-center rounded-full border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950"
            >
              {activeProjects.length}/{FREE_MAX_ACTIVE_PROJECTS} active projects
              {atProjectLimit && (
                <span className="ml-1.5 font-semibold text-primary">· Upgrade</span>
              )}
            </Link>
          )}
          <NewProposalButton atProjectLimit={atProjectLimit} />
        </div>
      </div>

      {/* Demo callout banner */}
      {isDemo && (
        <div className="flex flex-col gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="text-xs leading-relaxed text-indigo-950">
              <p className="font-semibold">Exploring the Northstar Studio Demo</p>
              <p className="mt-0.5 text-indigo-900/80">
                Try creating a proposal with the{" "}
                <strong className="font-medium">AI Scope Drafter</strong>, signing{" "}
                <strong className="font-medium">Marketing Website Redesign</strong> in its client
                portal, or approving the pending change order on{" "}
                <strong className="font-medium">Brand Identity Refresh</strong>.
              </p>
            </div>
          </div>
          {clientViewProject && (
            <Link
              href={`/p/${clientViewProject.public_slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ size: "sm", className: "shrink-0" })}
            >
              Try the client view
              <ExternalLink className="size-3.5" />
            </Link>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
              <span>Active Projects</span>
              <FolderKanban className="size-4 text-primary" />
            </div>
            <p className="tabular mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
              {activeProjects.length}
            </p>
            <p className="tabular mt-0.5 text-xs text-zinc-500">
              {draftCount} draft · {sentCount} sent · {approvedOnlyCount} approved
            </p>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
              <span>Locked Scope Value</span>
              <Lock className="size-4 text-emerald-600" />
            </div>
            <p className="tabular mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
              {formatCurrency(lockedScopeValue, defaultCurrency, { compact: true })}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Signed base fees + approved extras</p>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
              <span>Pending Change Orders</span>
              <Clock className="size-4 text-amber-600" />
            </div>
            <p className="tabular mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
              {formatCurrency(pendingChangeOrdersValue, defaultCurrency, { compact: true })}
            </p>
            <p className="tabular mt-0.5 text-xs text-zinc-500">
              {pluralize(pendingChangeOrderList.length, "order")} awaiting action
            </p>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
              <span>Approved Projects</span>
              <CheckCircle2 className="size-4 text-emerald-600" />
            </div>
            <p className="tabular mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
              {approvedList.length}
            </p>
            <p className="tabular mt-0.5 text-xs text-zinc-500">
              {approvedOnlyCount} in progress · {completedCount} completed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Searchable & Filterable Projects List */}
      <section className="space-y-3">
        <ProjectsList projects={visibleProjects} atProjectLimit={atProjectLimit} />
      </section>
    </div>
  );
}
