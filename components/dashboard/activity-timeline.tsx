import {
  CheckCircle2,
  Eye,
  FilePlus2,
  History,
  Lock,
  Send,
  XCircle,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUtcTimestamp } from "@/lib/format";
import type { AuditEvent, AuditEventType } from "@/types/database";

const EVENT_CONFIG: Record<
  AuditEventType,
  {
    label: string;
    icon: typeof Lock;
    badgeClass: string;
  }
> = {
  sent: {
    label: "Proposal sent to client",
    icon: Send,
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  viewed: {
    label: "Client portal viewed",
    icon: Eye,
    badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200",
  },
  approved: {
    label: "Scope signed & locked",
    icon: Lock,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  change_requested: {
    label: "Client requested additional work",
    icon: FilePlus2,
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  change_approved: {
    label: "Change order approved",
    icon: CheckCircle2,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  change_rejected: {
    label: "Change order declined",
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
          Tamper-evident record of proposal views, client signatures, and change-order decisions.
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
              const cfg = EVENT_CONFIG[event.event_type];
              const Icon = cfg.icon;
              const meta =
                event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
                  ? (event.metadata as Record<string, unknown>)
                  : null;
              const coTitle = typeof meta?.title === "string" ? meta.title : null;

              return (
                <li
                  key={event.id}
                  className="flex flex-col gap-1.5 border-l-2 border-zinc-200 pl-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${cfg.badgeClass}`}
                      >
                        <Icon className="size-3" />
                        {cfg.label}
                      </span>
                      {event.actor_name && (
                        <span className="text-xs font-medium text-zinc-900">
                          by {event.actor_name}
                        </span>
                      )}
                    </div>

                    {coTitle && (
                      <p className="text-xs text-zinc-600">Change order: {coTitle}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-zinc-400">
                      <span>Event: {event.id}</span>
                      {event.document_hash && (
                        <span>SHA-256: {event.document_hash.slice(0, 16)}…</span>
                      )}
                    </div>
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
