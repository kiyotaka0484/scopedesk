"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle2,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { createProjectAction, updateProjectAction } from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { AiScopeDrafterModal } from "@/components/projects/ai-scope-drafter-modal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/format";
import {
  SUPPORTED_CURRENCIES,
  type DraftedScope,
  type FieldErrors,
  type SupportedCurrency,
} from "@/lib/validations";

type ScopeDraftRow = {
  key: string;
  id?: string;
  title: string;
  description: string;
};

type MilestoneDraftRow = {
  key: string;
  id?: string;
  title: string;
  amount: string;
  dueDate: string;
};

export type ProposalInitialValues = {
  id: string;
  title: string;
  clientName: string;
  clientEmail: string;
  summary: string;
  currency: SupportedCurrency;
  status: "draft" | "sent";
  deliverables: { id?: string; title: string; description: string }[];
  outOfScope: { id?: string; title: string; description: string }[];
  milestones: { id?: string; title: string; amount: number; dueDate: string }[];
};

function makeKey(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function defaultDatePlus(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

export function ProposalForm({
  mode,
  defaultCurrency = "USD",
  atProjectLimit = false,
  initial,
  onUpdated,
}: {
  mode: "create" | "edit";
  defaultCurrency?: string;
  atProjectLimit?: boolean;
  initial?: ProposalInitialValues;
  onUpdated?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [submittingAs, setSubmittingAs] = useState<"draft" | "sent" | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const resolvedDefaultCurrency = SUPPORTED_CURRENCIES.includes(
    (initial?.currency ?? defaultCurrency) as SupportedCurrency,
  )
    ? ((initial?.currency ?? defaultCurrency) as SupportedCurrency)
    : "USD";

  const [title, setTitle] = useState(initial?.title ?? "");
  const [clientName, setClientName] = useState(initial?.clientName ?? "");
  const [clientEmail, setClientEmail] = useState(initial?.clientEmail ?? "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [currency, setCurrency] = useState<SupportedCurrency>(resolvedDefaultCurrency);

  const [deliverables, setDeliverables] = useState<ScopeDraftRow[]>(() =>
    initial?.deliverables.length
      ? initial.deliverables.map((d) => ({
          key: makeKey("del"),
          id: d.id,
          title: d.title,
          description: d.description,
        }))
      : [{ key: makeKey("del"), title: "", description: "" }],
  );

  const [outOfScope, setOutOfScope] = useState<ScopeDraftRow[]>(() =>
    initial?.outOfScope.length
      ? initial.outOfScope.map((o) => ({
          key: makeKey("oos"),
          id: o.id,
          title: o.title,
          description: o.description,
        }))
      : [{ key: makeKey("oos"), title: "", description: "" }],
  );

  const [milestones, setMilestones] = useState<MilestoneDraftRow[]>(() =>
    initial?.milestones.length
      ? initial.milestones.map((m) => ({
          key: makeKey("ms"),
          id: m.id,
          title: m.title,
          amount: String(m.amount),
          dueDate: m.dueDate,
        }))
      : [
          {
            key: makeKey("ms"),
            title: "Project deposit (50%)",
            amount: "2500",
            dueDate: defaultDatePlus(5),
          },
          {
            key: makeKey("ms"),
            title: "Final delivery (50%)",
            amount: "2500",
            dueDate: defaultDatePlus(30),
          },
        ],
  );

  const totalAmount = useMemo(
    () =>
      milestones.reduce((sum, m) => {
        const val = Number(m.amount);
        return sum + (Number.isFinite(val) && val >= 0 ? val : 0);
      }, 0),
    [milestones],
  );

  function applyDraftedScope(draft: DraftedScope) {
    setTitle(draft.title);
    setClientName(draft.clientName);
    setSummary(draft.summary);
    setDeliverables(
      draft.deliverables.map((d) => ({
        key: makeKey("del"),
        title: d.title,
        description: d.description ?? "",
      })),
    );
    setOutOfScope(
      draft.outOfScope.map((o) => ({
        key: makeKey("oos"),
        title: o.title,
        description: o.description ?? "",
      })),
    );
    setMilestones(
      draft.milestones.map((m) => ({
        key: makeKey("ms"),
        title: m.title,
        amount: String(m.amount),
        dueDate: m.dueDate ?? "",
      })),
    );
    setFieldErrors({});
  }

  function handleSave(targetStatus: "draft" | "sent") {
    if (mode === "create" && atProjectLimit) {
      setUpgradeOpen(true);
      return;
    }

    setFieldErrors({});
    setSubmittingAs(targetStatus);

    const payload = {
      title,
      clientName,
      clientEmail,
      summary,
      currency,
      status: targetStatus,
      deliverables: deliverables
        .filter((d) => d.title.trim() !== "" || d.description.trim() !== "")
        .map((d) => ({ id: d.id, title: d.title, description: d.description })),
      outOfScope: outOfScope
        .filter((o) => o.title.trim() !== "" || o.description.trim() !== "")
        .map((o) => ({ id: o.id, title: o.title, description: o.description })),
      milestones: milestones
        .filter((m) => m.title.trim() !== "" || m.amount.trim() !== "")
        .map((m) => ({
          id: m.id,
          title: m.title,
          amount: Number(m.amount || 0),
          dueDate: m.dueDate,
        })),
    };

    startTransition(async () => {
      try {
        const res =
          mode === "create"
            ? await createProjectAction(payload)
            : await updateProjectAction(initial!.id, payload);

        if (!res.ok) {
          if (res.fieldErrors) setFieldErrors(res.fieldErrors);
          if (res.code === "PLAN_LIMIT_PROJECTS") {
            setUpgradeOpen(true);
          }
          toast.error(res.error ?? "Could not save proposal.");
          return;
        }

        if (targetStatus === "sent") {
          const slug = res.data?.publicSlug;
          if (res.data?.emailSent) {
            toast.success("Proposal emailed to client and portal link is live.");
          } else if (slug) {
            toast.success("Proposal saved and ready for client signature.", {
              action: {
                label: "Copy link",
                onClick: async () => {
                  try {
                    await navigator.clipboard.writeText(`${window.location.origin}/p/${slug}`);
                    toast.success("Client portal link copied to clipboard.");
                  } catch {
                    toast.error("Could not copy link automatically.");
                  }
                },
              },
            });
          } else {
            toast.success("Proposal saved and ready for client signature.");
          }
        } else {
          toast.success("Proposal saved as draft.");
        }

        if (mode === "create" && res.id) {
          router.push(`/dashboard/projects/${res.id}`);
        } else {
          router.refresh();
          onUpdated?.();
        }
      } finally {
        setSubmittingAs(null);
      }
    });
  }

  return (
    <div className="space-y-6">
      {mode === "create" && atProjectLimit && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Free plan active project limit reached (3/3)</p>
              <p className="mt-0.5 text-amber-900/80">
                Upgrade to ScopeDesk Pro to save additional active proposals, or mark a finished
                project as Completed first.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/billing"
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            Upgrade to Pro
          </Link>
        </div>
      )}

      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="projects"
      />

      {/* Top Toolbar: AI Drafter + Live Total */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white px-4 py-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <AiScopeDrafterModal currency={currency} onApply={applyDraftedScope} />
          <span className="text-xs text-zinc-500">
            Paste any client email to pre-fill deliverables, exclusions, and milestones.
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5">
          <span className="text-xs font-medium text-zinc-500">Auto-calculated total:</span>
          <span className="tabular text-sm font-semibold text-zinc-950">
            {formatCurrency(totalAmount, currency)}
          </span>
        </div>
      </div>

      {/* Project & Client Basics */}
      <Card className="border-zinc-200/90 bg-white shadow-2xs">
        <CardHeader className="border-b border-zinc-100 pb-4">
          <CardTitle className="text-base font-semibold text-zinc-950">
            Proposal Details
          </CardTitle>
          <CardDescription>
            Core information shown at the top of the client approval portal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <div className="space-y-1.5">
              <Label htmlFor="prop-title">Project title</Label>
              <Input
                id="prop-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Marketing Website Redesign"
                required
                aria-invalid={Boolean(fieldErrors.title)}
              />
              {fieldErrors.title?.[0] && (
                <p className="text-xs text-destructive">{fieldErrors.title[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-currency">Currency</Label>
              <select
                id="prop-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="flex h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prop-client-name">Client / company name</Label>
              <Input
                id="prop-client-name"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Lumen Health Clinic"
                required
                aria-invalid={Boolean(fieldErrors.clientName)}
              />
              {fieldErrors.clientName?.[0] && (
                <p className="text-xs text-destructive">{fieldErrors.clientName[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-client-email">
                Client email <span className="font-normal text-zinc-400">(optional)</span>
              </Label>
              <Input
                id="prop-client-email"
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="ops@clientcompany.com"
                aria-invalid={Boolean(fieldErrors.clientEmail)}
              />
              {fieldErrors.clientEmail?.[0] && (
                <p className="text-xs text-destructive">{fieldErrors.clientEmail[0]}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prop-summary">Executive summary</Label>
            <Textarea
              id="prop-summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={3}
              placeholder="Summarize the project goal, timeline, and key outcomes..."
              aria-invalid={Boolean(fieldErrors.summary)}
            />
            {fieldErrors.summary?.[0] && (
              <p className="text-xs text-destructive">{fieldErrors.summary[0]}</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Deliverables + Out-of-Scope Shield */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* In-Scope Deliverables */}
        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardHeader className="border-b border-zinc-100 pb-4">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                <CheckCircle2 className="size-4 text-primary" />
                Deliverables (In-Scope)
              </CardTitle>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() =>
                  setDeliverables((prev) => [
                    ...prev,
                    { key: makeKey("del"), title: "", description: "" },
                  ])
                }
              >
                <Plus className="size-3" />
                Add item
              </Button>
            </div>
            <CardDescription>
              Concrete deliverables included in the base fee.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3 pt-4">
            {fieldErrors.deliverables?.[0] && (
              <p className="text-xs font-medium text-destructive">
                {fieldErrors.deliverables[0]}
              </p>
            )}
            {deliverables.map((item, idx) => (
              <div
                key={item.key}
                className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3"
              >
                <div className="flex items-center gap-2">
                  <Input
                    value={item.title}
                    onChange={(e) =>
                      setDeliverables((prev) =>
                        prev.map((row) =>
                          row.key === item.key ? { ...row, title: e.target.value } : row,
                        ),
                      )
                    }
                    placeholder={`Deliverable #${idx + 1}`}
                    className="h-8 bg-white text-sm"
                  />
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={idx === 0}
                      aria-label="Move deliverable up"
                      onClick={() => setDeliverables((prev) => moveItem(prev, idx, -1))}
                    >
                      <ArrowUp className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={idx === deliverables.length - 1}
                      aria-label="Move deliverable down"
                      onClick={() => setDeliverables((prev) => moveItem(prev, idx, 1))}
                    >
                      <ArrowDown className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={deliverables.length <= 1}
                      aria-label="Remove deliverable"
                      onClick={() =>
                        setDeliverables((prev) => prev.filter((row) => row.key !== item.key))
                      }
                    >
                      <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                    </Button>
                  </div>
                </div>
                <Input
                  value={item.description}
                  onChange={(e) =>
                    setDeliverables((prev) =>
                      prev.map((row) =>
                        row.key === item.key ? { ...row, description: e.target.value } : row,
                      ),
                    )
                  }
                  placeholder="Optional boundary or acceptance detail..."
                  className="h-7 bg-white text-xs text-zinc-600"
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Out-of-Scope Shield */}
        <Card className="border-amber-200/80 bg-amber-50/25 shadow-2xs">
          <CardHeader className="border-b border-amber-200/60 pb-4">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                <ShieldCheck className="size-4 text-amber-600" />
                Scope-Creep Shield (Out-of-Scope)
              </CardTitle>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() =>
                  setOutOfScope((prev) => [
                    ...prev,
                    { key: makeKey("oos"), title: "", description: "" },
                  ])
                }
              >
                <Plus className="size-3" />
                Add exclusion
              </Button>
            </div>
            <CardDescription>
              Explicitly excluded work. Clients confirm these boundaries before signing.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3 pt-4">
            {outOfScope.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No exclusions yet. Add items to protect against unpaid scope creep.
              </p>
            ) : (
              outOfScope.map((item, idx) => (
                <div
                  key={item.key}
                  className="space-y-2 rounded-lg border border-amber-200/70 bg-white p-3"
                >
                  <div className="flex items-center gap-2">
                    <Ban className="size-3.5 shrink-0 text-amber-600" />
                    <Input
                      value={item.title}
                      onChange={(e) =>
                        setOutOfScope((prev) =>
                          prev.map((row) =>
                            row.key === item.key ? { ...row, title: e.target.value } : row,
                          ),
                        )
                      }
                      placeholder={`Exclusion #${idx + 1} (e.g. Copywriting or paid ads)`}
                      className="h-8 text-sm"
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === 0}
                        aria-label="Move exclusion up"
                        onClick={() => setOutOfScope((prev) => moveItem(prev, idx, -1))}
                      >
                        <ArrowUp className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === outOfScope.length - 1}
                        aria-label="Move exclusion down"
                        onClick={() => setOutOfScope((prev) => moveItem(prev, idx, 1))}
                      >
                        <ArrowDown className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Remove exclusion"
                        onClick={() =>
                          setOutOfScope((prev) => prev.filter((row) => row.key !== item.key))
                        }
                      >
                        <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <Input
                    value={item.description}
                    onChange={(e) =>
                      setOutOfScope((prev) =>
                        prev.map((row) =>
                          row.key === item.key ? { ...row, description: e.target.value } : row,
                        ),
                      )
                    }
                    placeholder="Optional note (e.g. Quoted separately via change order)"
                    className="h-7 text-xs text-zinc-600"
                  />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Payment Milestones */}
      <Card className="border-zinc-200/90 bg-white shadow-2xs">
        <CardHeader className="border-b border-zinc-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold text-zinc-950">
                Payment Milestones
              </CardTitle>
              <CardDescription>
                The proposal total automatically sums all milestone amounts.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <span className="tabular text-sm font-semibold text-zinc-950">
                Total: {formatCurrency(totalAmount, currency)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() =>
                  setMilestones((prev) => [
                    ...prev,
                    {
                      key: makeKey("ms"),
                      title: "",
                      amount: "0",
                      dueDate: defaultDatePlus(30),
                    },
                  ])
                }
              >
                <Plus className="size-3" />
                Add milestone
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 pt-4">
          {fieldErrors.milestones?.[0] && (
            <p className="text-xs font-medium text-destructive">{fieldErrors.milestones[0]}</p>
          )}
          {milestones.map((m, idx) => (
            <div
              key={m.key}
              className="grid gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3 sm:grid-cols-[1fr_140px_160px_auto] sm:items-center"
            >
              <Input
                value={m.title}
                onChange={(e) =>
                  setMilestones((prev) =>
                    prev.map((row) =>
                      row.key === m.key ? { ...row, title: e.target.value } : row,
                    ),
                  )
                }
                placeholder={`Milestone #${idx + 1} (e.g. Kickoff deposit)`}
                className="h-8 bg-white text-sm"
              />
              <Input
                type="number"
                step="0.01"
                min="0"
                value={m.amount}
                onChange={(e) =>
                  setMilestones((prev) =>
                    prev.map((row) =>
                      row.key === m.key ? { ...row, amount: e.target.value } : row,
                    ),
                  )
                }
                placeholder="0.00"
                aria-label="Milestone amount"
                className="tabular h-8 bg-white text-sm"
              />
              <Input
                type="date"
                value={m.dueDate}
                onChange={(e) =>
                  setMilestones((prev) =>
                    prev.map((row) =>
                      row.key === m.key ? { ...row, dueDate: e.target.value } : row,
                    ),
                  )
                }
                aria-label="Milestone due date"
                className="h-8 bg-white text-xs"
              />
              <div className="flex items-center justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={idx === 0}
                  aria-label="Move milestone up"
                  onClick={() => setMilestones((prev) => moveItem(prev, idx, -1))}
                >
                  <ArrowUp className="size-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={idx === milestones.length - 1}
                  aria-label="Move milestone down"
                  onClick={() => setMilestones((prev) => moveItem(prev, idx, 1))}
                >
                  <ArrowDown className="size-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={milestones.length <= 1}
                  aria-label="Remove milestone"
                  onClick={() =>
                    setMilestones((prev) => prev.filter((row) => row.key !== m.key))
                  }
                >
                  <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Submit Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-4 shadow-2xs">
        <p className="text-xs text-zinc-500">
          Drafts remain private. Marking as <strong className="text-zinc-800">Sent</strong>{" "}
          activates the shareable client approval portal.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => handleSave("draft")}
          >
            {isPending && submittingAs === "draft" ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Saving draft...
              </>
            ) : (
              "Save as Draft"
            )}
          </Button>

          <Button
            type="button"
            disabled={isPending}
            onClick={() => handleSave("sent")}
          >
            {isPending && submittingAs === "sent" ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Publishing...
              </>
            ) : (
              <>
                <Send className="size-3.5" />
                {mode === "create" ? "Save & Publish Portal" : "Save & Mark as Sent"}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
