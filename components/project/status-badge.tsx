import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ChangeOrderStatus, MilestoneStatus, ProjectStatus } from "@/types/database";

const tone = {
  neutral: "border-zinc-200 bg-zinc-50 text-zinc-700",
  info: "border-indigo-200 bg-indigo-50 text-indigo-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  danger: "border-red-200 bg-red-50 text-red-700",
} as const;

type Tone = keyof typeof tone;

function Pill({ t, label, className }: { t: Tone; label: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium", tone[t], className)}>
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", {
          "bg-zinc-400": t === "neutral",
          "bg-indigo-500": t === "info",
          "bg-emerald-500": t === "success",
          "bg-amber-500": t === "warning",
          "bg-red-500": t === "danger",
        })}
      />
      {label}
    </Badge>
  );
}

const projectMap: Record<ProjectStatus, [Tone, string]> = {
  draft: ["neutral", "Draft"],
  sent: ["warning", "Awaiting signature"],
  approved: ["info", "Signed & locked"],
  completed: ["success", "Completed"],
};

const milestoneMap: Record<MilestoneStatus, [Tone, string]> = {
  pending: ["neutral", "Pending"],
  in_progress: ["info", "In progress"],
  paid: ["success", "Paid"],
};

const changeOrderMap: Record<ChangeOrderStatus, [Tone, string]> = {
  pending: ["warning", "Pending approval"],
  approved: ["success", "Approved"],
  rejected: ["danger", "Declined"],
};

export function ProjectStatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  const [t, label] = projectMap[status];
  return <Pill t={t} label={label} className={className} />;
}

export function MilestoneStatusBadge({ status }: { status: MilestoneStatus }) {
  const [t, label] = milestoneMap[status];
  return <Pill t={t} label={label} />;
}

export function ChangeOrderStatusBadge({
  status,
  awaitingQuote,
}: {
  status: ChangeOrderStatus;
  awaitingQuote?: boolean;
}) {
  if (awaitingQuote && status === "pending") return <Pill t="neutral" label="Awaiting quote" />;
  const [t, label] = changeOrderMap[status];
  return <Pill t={t} label={label} />;
}
