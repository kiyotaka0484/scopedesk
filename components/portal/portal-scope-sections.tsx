"use client";

import { Ban, Calendar, CheckCircle2, Circle, ShieldCheck } from "lucide-react";

import { MilestoneStatusBadge } from "@/components/project/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/format";
import type { PublicProject } from "@/types/portal";

export function PortalScopeGrid({
  deliverables,
  outOfScope,
  progress,
}: {
  deliverables: PublicProject["scope_items"];
  outOfScope: PublicProject["scope_items"];
  progress: { done: number; total: number };
}) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card className="print-avoid-break border-zinc-200/90 bg-white shadow-xs print:shadow-none">
        <CardHeader className="border-b border-zinc-100 pb-4">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
              <CheckCircle2 className="size-4 text-primary" />
              Included Deliverables
            </CardTitle>
            <span className="tabular text-xs font-medium text-zinc-500">
              {progress.done}/{progress.total} done
            </span>
          </div>
          <CardDescription>Items explicitly covered in the agreed project fee.</CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          {deliverables.length === 0 ? (
            <p className="text-sm text-zinc-500">No deliverables listed yet.</p>
          ) : (
            <ul className="space-y-3">
              {deliverables.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5">
                  {item.is_completed ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 size-4 shrink-0 text-zinc-300" />
                  )}
                  <div>
                    <p
                      className={
                        item.is_completed
                          ? "text-sm font-medium text-zinc-500 line-through"
                          : "text-sm font-medium text-zinc-900"
                      }
                    >
                      {item.title}
                    </p>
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

      <Card className="print-avoid-break border-amber-200/90 bg-amber-50/35 shadow-xs print:shadow-none">
        <CardHeader className="border-b border-amber-200/60 pb-4">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
            <ShieldCheck className="size-4 text-amber-600" />
            Out-of-Scope Shield
          </CardTitle>
          <CardDescription className="text-amber-950/75">
            Excluded from this agreement. Anything listed below requires a separate paid change
            order before work begins.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          {outOfScope.length === 0 ? (
            <p className="text-sm text-zinc-500">No exclusions specified.</p>
          ) : (
            <ul className="space-y-3">
              {outOfScope.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5">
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
  );
}

export function PortalMilestonesCard({
  milestones,
  currency,
}: {
  milestones: PublicProject["milestones"];
  currency: string;
}) {
  return (
    <Card className="print-avoid-break border-zinc-200/90 bg-white shadow-xs print:shadow-none">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <CardTitle className="text-base font-semibold text-zinc-950">Payment Milestones</CardTitle>
        <CardDescription>Schedule of payments tied to project progress.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {milestones.length === 0 ? (
          <p className="p-6 text-sm text-zinc-500">No payment milestones listed.</p>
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
                <div className="flex items-center gap-3">
                  <MilestoneStatusBadge status={m.status} />
                  <span className="tabular text-sm font-semibold text-zinc-950">
                    {formatCurrency(m.amount, currency)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
