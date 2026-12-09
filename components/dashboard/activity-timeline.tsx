import {
  CheckCircle2,
  CircleDollarSign,
  Eye,
  FilePlus2,
  Flag,
  History,
  Lock,
  Receipt,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUtcTimestamp } from "@/lib/format";
import { formatAuditEventForTimeline } from "@/lib/project-rules";
import type { AuditEvent, AuditEventType } from "@/types/database";

const EVENT_VISUALS: Record<
  AuditEventType,
  {
    icon: typeof Lock;
    badgeClass: string;
  }
> = {
  sent: {
    icon: Send,
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  viewed: {
    icon: Eye,
    badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200",
  },
  approved: {
    icon: Lock,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  completed: {
    icon: Flag,
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  project_reopened: {
    icon: RotateCcw,
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  milestone_paid: {
    icon: CircleDollarSign,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  milestone_status_changed: {
    icon: RefreshCw,
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  change_requested: {
    icon: FilePlus2,
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  change_quoted: {
    icon: Receipt,
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  change_approved: {
    icon: CheckCircle2,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  change_rejected: {
    icon: XCircle,
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
};

export function ActivityTimeline({ events }: { events: AuditEvent[] }) {
  return (
    <Card className="border-zinc-200/90 bg-white shadow-2xs">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
          <History className="size-4 text-primary" />
          Activity &amp; Audit Trail
        </CardTitle>
        <CardDescription>
          Tamper-evident record of proposal activity, client signatures, change-order quotes, and
          completion milestones.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-4">
        {events.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No portal activity recorded yet. Events appear automatically once you send this proposal.
          </p>
        ) : (
          <ol className="space-y-4">
            {events.map((event) => {
              const visuals = EVENT_VISUALS[event.event_type] ?? EVENT_VISUALS.viewed;
              const Icon = visuals.icon;
              const formatted = formatAuditEventForTimeline(event);

              return (
                <li
                  key={event.id}
                  className="flex flex-col gap-1.5 border-l-2 border-zinc-200 pl-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${visuals.badgeClass}`}
                      >
                        <Icon className="size-3" />
                        {formatted.label}
                      </span>
                      {formatted.actorLabel && (
                        <span className="text-xs font-medium text-zinc-900">
                          {formatted.actorLabel}
                        </span>
                      )}
                    </div>

                    {formatted.detailLines.map((line) => (
                      <p key={line} className="text-xs text-zinc-600">
                        {line}
                      </p>
                    ))}

                    {formatted.verificationNote && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                        <ShieldCheck className="size-3 shrink-0" />
                        {formatted.verificationNote}
                      </p>
                    )}
                  </div>

                  <span className="tabular shrink-0 text-xs text-zinc-500">
                    {formatUtcTimestamp(event.created_at)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
