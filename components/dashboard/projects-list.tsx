"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import {
  ArrowUpRight,
  Copy,
  FolderKanban,
  Loader2,
  Lock,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { duplicateProjectAction } from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { CopyLinkButton } from "@/components/dashboard/copy-link-button";
import { DeleteProjectDialog } from "@/components/dashboard/delete-project-dialog";
import { NewProposalButton } from "@/components/dashboard/new-proposal-button";
import { ProjectStatusBadge } from "@/components/project/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatDateTime, pluralize } from "@/lib/format";
import {
  unmarkProjectDeleting,
  useOptimisticDeletedProjectIds,
} from "@/lib/optimistic-deletes";
import { contractTotal, deliverableProgress } from "@/lib/projects";
import { cn } from "@/lib/utils";
import type {
  ChangeOrder,
  Milestone,
  Project,
  ProjectStatus,
  ScopeItem,
} from "@/types/database";

export type ProjectWithRelations = Project & {
  scope_items: ScopeItem[];
  milestones: Milestone[];
  change_orders: ChangeOrder[];
};

const FILTER_OPTIONS: { value: "all" | ProjectStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "approved", label: "Approved" },
  { value: "completed", label: "Completed" },
];

type OptimisticListItem = ProjectWithRelations & { __optimistic?: boolean };

type OptimisticProjectsAction =
  | { type: "delete"; id: string }
  | { type: "duplicate"; source: ProjectWithRelations; tempId: string };

export function ProjectsList({
  projects,
  atProjectLimit = false,
}: {
  projects: ProjectWithRelations[];
  atProjectLimit?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ProjectStatus>("all");
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [, startDuplicateTransition] = useTransition();
  const deletingIds = useOptimisticDeletedProjectIds();

  // Clean up optimistic deletion markers once server props no longer contain them.
  useEffect(() => {
    if (deletingIds.size === 0) return;
    const serverIds = new Set(projects.map((p) => p.id));
    for (const id of deletingIds) {
      if (!serverIds.has(id)) {
        unmarkProjectDeleting(id);
      }
    }
  }, [projects, deletingIds]);

  const visibleServerProjects = useMemo(
    () => (deletingIds.size === 0 ? projects : projects.filter((p) => !deletingIds.has(p.id))),
    [projects, deletingIds],
  );

  const [optimisticProjects, dispatchOptimistic] = useOptimistic<
    OptimisticListItem[],
    OptimisticProjectsAction
  >(visibleServerProjects, (state, action) => {
    if (action.type === "delete") {
      return state.filter((p) => p.id !== action.id);
    }
    const copyTitle = `${action.source.title} (Copy)`.slice(0, 200);
    const optimisticCopy: OptimisticListItem = {
      ...action.source,
      id: action.tempId,
      title: copyTitle,
      status: "draft",
      approved_by_name: null,
      approved_at: null,
      locked_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      scope_items: action.source.scope_items.map((item) => ({
        ...item,
        is_completed: false,
      })),
      milestones: action.source.milestones.map((m) => ({
        ...m,
        status: "pending",
      })),
      change_orders: [],
      __optimistic: true,
    };
    return [optimisticCopy, ...state];
  });

  function handleDuplicate(project: ProjectWithRelations) {
    if (atProjectLimit) {
      setUpgradeOpen(true);
      return;
    }

    setDuplicatingId(project.id);
    startDuplicateTransition(async () => {
      try {
        dispatchOptimistic({
          type: "duplicate",
          source: project,
          tempId: `optimistic-copy-${project.id}`,
        });
        const res = await duplicateProjectAction(project.id);
        if (!res.ok) {
          if (res.code === "PLAN_LIMIT_PROJECTS") setUpgradeOpen(true);
          toast.error(res.error ?? "Could not duplicate proposal.");
          return;
        }
        toast.success("Proposal duplicated as a new draft.");
        if (res.id) router.push(`/dashboard/projects/${res.id}`);
        else router.refresh();
      } finally {
        setDuplicatingId(null);
      }
    });
  }

  const counts = useMemo(() => {
    const map: Record<"all" | ProjectStatus, number> = {
      all: optimisticProjects.length,
      draft: 0,
      sent: 0,
      approved: 0,
      completed: 0,
    };
    for (const p of optimisticProjects) map[p.status] += 1;
    return map;
  }, [optimisticProjects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return optimisticProjects.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.client_name.toLowerCase().includes(q) ||
        (p.client_email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [optimisticProjects, query, statusFilter]);

  const isFiltered = statusFilter !== "all" || query.trim().length > 0;
  const totalCount = optimisticProjects.length;
  const filteredCount = filtered.length;

  const sectionHeading = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold text-zinc-900">
        Client Proposals &amp; Projects
        {totalCount > 0 && !isFiltered && (
          <span className="tabular ml-1.5 font-normal text-zinc-500">({totalCount})</span>
        )}
        {totalCount > 0 && isFiltered && (
          <span className="tabular ml-1.5 font-normal text-zinc-500">
            · Showing {filteredCount} of {totalCount}
          </span>
        )}
      </h2>
    </div>
  );

  if (optimisticProjects.length === 0) {
    return (
      <div className="space-y-3">
        {sectionHeading}
        <Card className="border-dashed border-zinc-300 bg-white shadow-none">
          <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex size-10 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50">
              <FolderKanban className="size-5 text-zinc-500" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-zinc-950">No proposals yet</h3>
            <p className="mt-1 max-w-md text-sm text-zinc-600">
              Create your first proposal with deliverables, an explicit out-of-scope shield, and
              payment milestones—or paste a messy client brief into the AI Scope Drafter.
            </p>
            <div className="mt-5">
              <NewProposalButton atProjectLimit={atProjectLimit} />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {sectionHeading}
      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="projects"
      />
      {/* Search + Status Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950",
                )}
              >
                <span>{opt.label}</span>
                {counts[opt.value] > 0 && (
                  <span
                    className={cn(
                      "tabular rounded-full px-1.5 py-0.2 text-[11px]",
                      active ? "bg-white/15 text-white" : "bg-zinc-100 text-zinc-600",
                    )}
                  >
                    {counts[opt.value]}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search project or client..."
            aria-label="Search proposals"
            className="h-8 bg-white pr-8 pl-8 text-xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filtered Results */}
      {filtered.length === 0 ? (
        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              No proposals match your current filter.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Try a different status pill or clear your search query.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
            >
              Clear filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((project) => {
            const total = contractTotal(project.total_amount, project.change_orders);
            const progress = deliverableProgress(project.scope_items);
            const pendingCos = project.change_orders.filter(
              (co) => co.status === "pending",
            ).length;
            const isPublic = project.status !== "draft";

            const isOptimistic = Boolean(project.__optimistic);

            return (
              <Card
                key={project.id}
                className={cn(
                  "border-zinc-200/90 bg-white shadow-2xs transition-colors hover:border-zinc-300",
                  isOptimistic && "border-indigo-200 bg-indigo-50/30 opacity-80",
                )}
              >
                <CardContent className="p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {isOptimistic ? (
                          <span className="text-base font-semibold text-zinc-900">
                            {project.title}
                          </span>
                        ) : (
                          <Link
                            href={`/dashboard/projects/${project.id}`}
                            className="text-base font-semibold text-zinc-950 hover:text-primary"
                          >
                            {project.title}
                          </Link>
                        )}
                        <ProjectStatusBadge status={project.status} />
                        {isOptimistic && (
                          <Badge
                            variant="outline"
                            className="border-indigo-200 bg-white text-indigo-700"
                          >
                            <Loader2 className="mr-1 size-3 animate-spin" />
                            Creating copy…
                          </Badge>
                        )}
                        {pendingCos > 0 && (
                          <Badge
                            variant="outline"
                            className="border-amber-200 bg-amber-50 text-amber-800"
                          >
                            {pluralize(pendingCos, "pending change order")}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                        <span className="font-medium text-zinc-700">{project.client_name}</span>
                        <span>·</span>
                        <span>Created {formatDateTime(project.created_at)}</span>
                        {project.approved_by_name && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <Lock className="size-3" />
                              Signed by {project.approved_by_name}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3 pt-1">
                        <div className="h-1.5 w-36 overflow-hidden rounded-full bg-zinc-100">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${progress.percent}%` }}
                          />
                        </div>
                        <span className="tabular text-xs text-zinc-500">
                          {progress.done}/{progress.total} deliverables
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-100 pt-3 lg:justify-end lg:border-t-0 lg:pt-0">
                      <div className="text-left lg:text-right">
                        <p className="text-[11px] font-medium text-zinc-500">Contract total</p>
                        <p className="tabular text-lg font-semibold text-zinc-950">
                          {formatCurrency(total, project.currency)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isOptimistic && (
                          <Link
                            href={`/dashboard/projects/${project.id}`}
                            className={buttonVariants({ variant: "default", size: "sm" })}
                          >
                            Open
                          </Link>
                        )}

                        {isPublic && !isOptimistic && (
                          <>
                            <Link
                              href={`/p/${project.public_slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className={buttonVariants({ variant: "outline", size: "sm" })}
                            >
                              Client portal
                              <ArrowUpRight className="size-3.5" />
                            </Link>
                            <CopyLinkButton slug={project.public_slug} />
                          </>
                        )}

                        {!isOptimistic && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={duplicatingId === project.id}
                              onClick={() => handleDuplicate(project)}
                              aria-label={`Duplicate ${project.title}`}
                            >
                              {duplicatingId === project.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Copy className="size-3.5" />
                              )}
                              <span className="hidden sm:inline">
                                {duplicatingId === project.id ? "Duplicating…" : "Duplicate"}
                              </span>
                            </Button>

                            <DeleteProjectDialog
                              projectId={project.id}
                              projectTitle={project.title}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
