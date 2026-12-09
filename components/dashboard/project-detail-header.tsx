"use client";

import Link from "next/link";
import { useOptimistic } from "react";
import { ArrowLeft, ArrowUpRight, Lock } from "lucide-react";

import { CopyLinkButton } from "@/components/dashboard/copy-link-button";
import { ProjectStatusActions } from "@/components/dashboard/project-status-actions";
import { ProjectStatusBadge } from "@/components/project/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDateTime, pluralize } from "@/lib/format";
import type { ProjectStatus } from "@/types/database";

export function ProjectDetailHeader({
  projectId,
  projectTitle,
  publicSlug,
  status,
  clientName,
  clientEmail,
  summary,
  currency,
  baseTotal,
  milestoneTotal,
  milestoneCount,
  contractTotalAmount,
  paidTotal,
  deliverablesDone,
  deliverablesTotal,
  deliverablesPercent,
  unpaidMilestoneCount,
  atProjectLimit,
  lockedAt,
  approvedByName,
  approvedAt,
  extraDays,
}: {
  projectId: string;
  projectTitle: string;
  publicSlug: string;
  status: ProjectStatus;
  clientName: string;
  clientEmail: string | null;
  summary: string | null;
  currency: string;
  baseTotal: number;
  milestoneTotal: number;
  milestoneCount: number;
  contractTotalAmount: number;
  paidTotal: number;
  deliverablesDone: number;
  deliverablesTotal: number;
  deliverablesPercent: number;
  unpaidMilestoneCount: number;
  atProjectLimit: boolean;
  lockedAt: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  extraDays: number;
}) {
  const [optimisticStatus, setOptimisticStatus] = useOptimistic<ProjectStatus, ProjectStatus>(
    status,
    (_current, next) => next,
  );
  const isPublic = optimisticStatus !== "draft";

  return (
    <>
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
              <CopyLinkButton slug={publicSlug} label="Copy client link" />
              <Link
                href={`/p/${publicSlug}`}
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
            projectId={projectId}
            projectTitle={projectTitle}
            publicSlug={publicSlug}
            status={optimisticStatus}
            onOptimisticStatus={setOptimisticStatus}
            clientName={clientName}
            clientEmail={clientEmail}
            currency={currency}
            baseTotal={baseTotal}
            milestoneTotal={milestoneTotal}
            milestoneCount={milestoneCount}
            contractTotalAmount={contractTotalAmount}
            paidTotal={paidTotal}
            deliverablesDone={deliverablesDone}
            deliverablesTotal={deliverablesTotal}
            unpaidMilestoneCount={unpaidMilestoneCount}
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
                  {projectTitle}
                </h1>
                <ProjectStatusBadge status={optimisticStatus} />
              </div>

              <p className="text-sm text-zinc-600">
                Client: <span className="font-medium text-zinc-900">{clientName}</span>
                {clientEmail && <span className="text-zinc-400"> · {clientEmail}</span>}
              </p>

              {summary && (
                <p className="max-w-2xl pt-1 text-sm leading-relaxed text-zinc-600">{summary}</p>
              )}
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:w-auto">
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-zinc-500">Contract total</p>
                <p className="tabular mt-0.5 text-lg font-semibold text-zinc-950">
                  {formatCurrency(contractTotalAmount, currency)}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-zinc-500">Paid to date</p>
                <p className="tabular mt-0.5 text-lg font-semibold text-emerald-700">
                  {formatCurrency(paidTotal, currency)}
                </p>
              </div>
              <div className="col-span-2 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 sm:col-span-1">
                <p className="text-[11px] font-medium text-zinc-500">Completion</p>
                <p className="tabular mt-0.5 text-lg font-semibold text-zinc-950">
                  {deliverablesPercent}%
                </p>
              </div>
            </div>
          </div>

          {lockedAt && approvedByName && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <Lock className="size-3.5 shrink-0 text-emerald-700" />
                <span>
                  Signed &amp; locked by{" "}
                  <strong className="font-semibold">{approvedByName}</strong> on{" "}
                  {formatDateTime(approvedAt)}. Base scope is frozen.
                </span>
              </div>
              {extraDays > 0 && (
                <span className="tabular font-medium">
                  +{pluralize(extraDays, "day")} via change orders
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
