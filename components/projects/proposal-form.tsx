"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle2,
  LayoutTemplate,
  Loader2,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { createProjectAction, updateProjectAction } from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { AiScopeDrafterModal } from "@/components/projects/ai-scope-drafter-modal";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, pluralize } from "@/lib/format";
import { roundCurrency } from "@/lib/projects";
import { STARTER_TEMPLATES, type StarterTemplate } from "@/lib/starter-templates";
import {
  indexedFieldErrorsFrom,
  proposalInputSchema,
  SUPPORTED_CURRENCIES,
  type DraftedScope,
  type FieldErrors,
  type SupportedCurrency,
} from "@/lib/validations";
import type { MilestoneStatus } from "@/types/database";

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
  status?: MilestoneStatus;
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
  milestones: {
    id?: string;
    title: string;
    amount: number;
    dueDate: string;
    status?: MilestoneStatus;
  }[];
};

function makeKey(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

function serializeFormSnapshot(state: {
  title: string;
  clientName: string;
  clientEmail: string;
  summary: string;
  currency: SupportedCurrency;
  deliverables: ScopeDraftRow[];
  outOfScope: ScopeDraftRow[];
  milestones: MilestoneDraftRow[];
}) {
  return JSON.stringify({
    title: state.title,
    clientName: state.clientName,
    clientEmail: state.clientEmail,
    summary: state.summary,
    currency: state.currency,
    deliverables: state.deliverables.map((d) => ({
      id: d.id ?? null,
      title: d.title,
      description: d.description,
    })),
    outOfScope: state.outOfScope.map((o) => ({
      id: o.id ?? null,
      title: o.title,
      description: o.description,
    })),
    milestones: state.milestones.map((m) => ({
      id: m.id ?? null,
      title: m.title,
      amount: m.amount,
      dueDate: m.dueDate,
    })),
  });
}

function buildInitialDeliverables(initial?: ProposalInitialValues): ScopeDraftRow[] {
  return initial?.deliverables.length
    ? initial.deliverables.map((d) => ({
        key: makeKey("del"),
        id: d.id,
        title: d.title,
        description: d.description,
      }))
    : [{ key: makeKey("del"), title: "", description: "" }];
}

function buildInitialOutOfScope(initial?: ProposalInitialValues): ScopeDraftRow[] {
  return initial?.outOfScope.length
    ? initial.outOfScope.map((o) => ({
        key: makeKey("oos"),
        id: o.id,
        title: o.title,
        description: o.description,
      }))
    : [{ key: makeKey("oos"), title: "", description: "" }];
}

function buildInitialMilestones(initial?: ProposalInitialValues): MilestoneDraftRow[] {
  return initial?.milestones.length
    ? initial.milestones.map((m) => ({
        key: makeKey("ms"),
        id: m.id,
        title: m.title,
        amount: String(m.amount),
        dueDate: m.dueDate,
        status: m.status,
      }))
    : [{ key: makeKey("ms"), title: "", amount: "", dueDate: "" }];
}

export function ProposalForm({
  mode,
  defaultCurrency = "USD",
  atProjectLimit = false,
  isDemo = false,
  initial,
  onUpdated,
  onDirtyChange,
}: {
  mode: "create" | "edit";
  defaultCurrency?: string;
  atProjectLimit?: boolean;
  isDemo?: boolean;
  initial?: ProposalInitialValues;
  onUpdated?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const formRootRef = useRef<HTMLDivElement | null>(null);
  const [isPending, startTransition] = useTransition();
  const [submittingAs, setSubmittingAs] = useState<"draft" | "sent" | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [zeroTotalSaveOpen, setZeroTotalSaveOpen] = useState(false);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);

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
    buildInitialDeliverables(initial),
  );
  const [outOfScope, setOutOfScope] = useState<ScopeDraftRow[]>(() =>
    buildInitialOutOfScope(initial),
  );
  const [milestones, setMilestones] = useState<MilestoneDraftRow[]>(() =>
    buildInitialMilestones(initial),
  );

  const currentSnapshot = useMemo(
    () =>
      serializeFormSnapshot({
        title,
        clientName,
        clientEmail,
        summary,
        currency,
        deliverables,
        outOfScope,
        milestones,
      }),
    [title, clientName, clientEmail, summary, currency, deliverables, outOfScope, milestones],
  );

  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => currentSnapshot);
  const bypassUnsavedGuardRef = useRef(false);
  const isDirty = currentSnapshot !== savedSnapshot;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Browser tab close / reload warning when there are unsaved edits.
  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (bypassUnsavedGuardRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // In-app link navigation warning when there are unsaved edits.
  useEffect(() => {
    if (!isDirty) return;
    function handleDocumentClick(e: MouseEvent) {
      if (bypassUnsavedGuardRef.current) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const hrefAttr = anchor.getAttribute("href");
      if (!hrefAttr || hrefAttr.startsWith("#")) return;

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (nextUrl.origin !== window.location.origin) return;
      const currentUrl = new URL(window.location.href);
      if (nextUrl.pathname === currentUrl.pathname && nextUrl.search === currentUrl.search) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      setPendingNavHref(`${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    }

    document.addEventListener("click", handleDocumentClick, true);
    return () => document.removeEventListener("click", handleDocumentClick, true);
  }, [isDirty]);

  const clearFieldError = useCallback((...keys: string[]) => {
    setFieldErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const key of keys) {
        if (next[key]) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const focusFirstInvalidField = useCallback((errors: FieldErrors) => {
    const errorKeys = Object.keys(errors).filter((k) => (errors[k]?.length ?? 0) > 0);
    if (errorKeys.length === 0) return;

    const root = formRootRef.current ?? document;
    window.requestAnimationFrame(() => {
      // Find first matching control in DOM order so scrolling matches visual flow.
      const candidates = root.querySelectorAll<HTMLElement>("[data-field]");
      for (const el of candidates) {
        const field = el.dataset.field;
        if (field && errorKeys.includes(field)) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          if (typeof el.focus === "function") {
            el.focus({ preventScroll: true });
          }
          return;
        }
      }

      const fallback = root.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (fallback) {
        fallback.scrollIntoView({ behavior: "smooth", block: "center" });
        if (typeof fallback.focus === "function") {
          fallback.focus({ preventScroll: true });
        }
      }
    });
  }, []);

  const totalAmount = useMemo(
    () =>
      roundCurrency(
        milestones.reduce((sum, m) => {
          const trimmed = m.amount.trim();
          if (trimmed === "") return sum;
          const val = Number(trimmed);
          return sum + (Number.isFinite(val) && val >= 0 ? val : 0);
        }, 0),
      ),
    [milestones],
  );

  const nonEmptyMilestonesCount = useMemo(
    () => milestones.filter((m) => m.title.trim() !== "" || m.amount.trim() !== "").length,
    [milestones],
  );

  function buildPayload(targetStatus: "draft" | "sent") {
    return {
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
          amount: m.amount.trim(),
          dueDate: m.dueDate,
        })),
    };
  }

  function validateClientPayload(targetStatus: "draft" | "sent") {
    const payload = buildPayload(targetStatus);
    const parsed = proposalInputSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors = indexedFieldErrorsFrom(parsed.error);
      setFieldErrors(nextErrors);
      focusFirstInvalidField(nextErrors);
      toast.error("Please fix the highlighted proposal fields.");
      return null;
    }
    return payload;
  }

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
    setMilestones((prev) => {
      const paidExisting = prev.filter((m) => m.status === "paid");
      const draftedRows = draft.milestones.map((m) => ({
        key: makeKey("ms"),
        title: m.title,
        amount: String(m.amount),
        dueDate: m.dueDate ?? "",
      }));
      return [...paidExisting, ...draftedRows];
    });
    setFieldErrors({});
  }

  function applyStarterTemplate(template: StarterTemplate) {
    const built = template.build();
    setTitle(built.title);
    setSummary(built.summary);
    setDeliverables(
      built.deliverables.map((d) => ({
        key: makeKey("del"),
        title: d.title,
        description: d.description ?? "",
      })),
    );
    setOutOfScope(
      built.outOfScope.map((o) => ({
        key: makeKey("oos"),
        title: o.title,
        description: o.description ?? "",
      })),
    );
    setMilestones((prev) => {
      const paidExisting = prev.filter((m) => m.status === "paid");
      const rows = built.milestones.map((m) => ({
        key: makeKey("ms"),
        title: m.title,
        amount: String(m.amount),
        dueDate: m.dueDate ?? "",
      }));
      return [...paidExisting, ...rows];
    });
    setFieldErrors({});
    toast.success(`Loaded "${template.label}" starter template.`);
  }

  function handleSaveClick(targetStatus: "draft" | "sent") {
    if (mode === "create" && atProjectLimit) {
      setUpgradeOpen(true);
      return;
    }

    const payload = validateClientPayload(targetStatus);
    if (!payload) return;

    if (targetStatus === "sent") {
      setSendConfirmOpen(true);
      return;
    }

    if (totalAmount <= 0) {
      setZeroTotalSaveOpen(true);
      return;
    }

    executeSave(targetStatus, payload);
  }

  function executeSave(
    targetStatus: "draft" | "sent",
    validatedPayload?: ReturnType<typeof buildPayload>,
  ) {
    const payload = validatedPayload ?? validateClientPayload(targetStatus);
    if (!payload) {
      setSendConfirmOpen(false);
      setZeroTotalSaveOpen(false);
      return;
    }

    setFieldErrors({});
    setSubmittingAs(targetStatus);

    startTransition(async () => {
      try {
        const res =
          mode === "create"
            ? await createProjectAction(payload)
            : await updateProjectAction(initial!.id, payload);

        if (!res.ok) {
          setSendConfirmOpen(false);
          setZeroTotalSaveOpen(false);
          if (res.fieldErrors) {
            setFieldErrors(res.fieldErrors);
            focusFirstInvalidField(res.fieldErrors);
          }
          if (res.code === "PLAN_LIMIT_PROJECTS") {
            setUpgradeOpen(true);
          }
          toast.error(res.error ?? "Could not save proposal.");
          return;
        }

        setSendConfirmOpen(false);
        setZeroTotalSaveOpen(false);
        bypassUnsavedGuardRef.current = true;
        setSavedSnapshot(currentSnapshot);
        onDirtyChange?.(false);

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
          toast.success("Proposal saved.");
        }

        if (mode === "create" && res.id) {
          router.push(`/dashboard/projects/${res.id}`);
        } else {
          router.refresh();
          onUpdated?.();
          bypassUnsavedGuardRef.current = false;
        }
      } finally {
        setSubmittingAs(null);
      }
    });
  }

  const draftSaveTarget: "draft" | "sent" =
    mode === "edit" && initial?.status === "sent" ? "sent" : "draft";

  return (
    <div
      ref={formRootRef}
      data-unsaved-dirty={isDirty ? "true" : undefined}
      className="space-y-6"
    >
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

      <UpgradePlanModal open={upgradeOpen} onOpenChange={setUpgradeOpen} reason="projects" />

      {/* Confirm Send to Client Dialog */}
      <Dialog open={sendConfirmOpen} onOpenChange={setSendConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send proposal to client?</DialogTitle>
            <DialogDescription>
              Review the client details and milestone schedule before publishing the approval
              portal.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Client</span>
              <span className="font-medium text-zinc-950">{clientName.trim() || "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Client email</span>
              <span className="font-medium text-zinc-950">
                {clientEmail.trim() || "Not set (share link manually)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-2">
              <span className="text-zinc-500">Proposal total</span>
              <span className="tabular font-semibold text-zinc-950">
                {formatCurrency(totalAmount, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">
                Milestone sum ({pluralize(nonEmptyMilestonesCount, "milestone")})
              </span>
              <span className="tabular font-semibold text-zinc-950">
                {formatCurrency(totalAmount, currency)}
              </span>
            </div>
          </div>

          {totalAmount <= 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p>
                This proposal has a <strong>{formatCurrency(0, currency)}</strong> total. Confirm
                this is intentional before sending it to your client.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setSendConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={isPending} onClick={() => executeSave("sent")}>
              {isPending && submittingAs === "sent" ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Send className="size-3.5" />
                  {totalAmount <= 0 ? "Confirm & Send ($0)" : "Confirm & Send"}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Save Zero-Dollar Proposal Dialog */}
      <Dialog open={zeroTotalSaveOpen} onOpenChange={setZeroTotalSaveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              Save proposal with {formatCurrency(0, currency)} total?
            </DialogTitle>
            <DialogDescription>
              The payment milestones currently sum to {formatCurrency(0, currency)}. Review your
              milestone amounts or confirm if a zero-fee proposal is intentional.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setZeroTotalSaveOpen(false)}
            >
              Review milestones
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={() => executeSave(draftSaveTarget)}
            >
              {isPending && submittingAs === draftSaveTarget ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save anyway"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unsaved Changes Navigation Guard Dialog */}
      <Dialog
        open={pendingNavHref !== null}
        onOpenChange={(open) => {
          if (!open) setPendingNavHref(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              Leave without saving?
            </DialogTitle>
            <DialogDescription>
              You have unsaved changes to this proposal. If you leave now, your edits will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingNavHref(null)}>
              Stay on page
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const target = pendingNavHref;
                bypassUnsavedGuardRef.current = true;
                setPendingNavHref(null);
                onDirtyChange?.(false);
                if (target) router.push(target);
              }}
            >
              Discard changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Top Toolbar: AI Drafter + Starter Templates + Live Total */}
      <div className="space-y-3 rounded-xl border border-zinc-200/90 bg-white px-4 py-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <AiScopeDrafterModal currency={currency} isDemo={isDemo} onApply={applyDraftedScope} />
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

        {mode === "create" && (
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
              <LayoutTemplate className="size-3.5 text-zinc-400" />
              Starter templates:
            </span>
            {STARTER_TEMPLATES.map((tpl) => (
              <Button
                key={tpl.id}
                type="button"
                variant="outline"
                size="xs"
                title={tpl.tagline}
                onClick={() => applyStarterTemplate(tpl)}
              >
                {tpl.label}
              </Button>
            ))}
          </div>
        )}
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
                data-field="title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  clearFieldError("title");
                }}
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
                data-field="currency"
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value as SupportedCurrency);
                  clearFieldError("currency");
                }}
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
                data-field="clientName"
                value={clientName}
                onChange={(e) => {
                  setClientName(e.target.value);
                  clearFieldError("clientName");
                }}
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
                data-field="clientEmail"
                type="email"
                value={clientEmail}
                onChange={(e) => {
                  setClientEmail(e.target.value);
                  clearFieldError("clientEmail");
                }}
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
              data-field="summary"
              value={summary}
              onChange={(e) => {
                setSummary(e.target.value);
                clearFieldError("summary");
              }}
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
                onClick={() => {
                  setDeliverables((prev) => [
                    ...prev,
                    { key: makeKey("del"), title: "", description: "" },
                  ]);
                  clearFieldError("deliverables");
                }}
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
            {deliverables.map((item, idx) => {
              const titleErr = fieldErrors[`deliverables.${idx}.title`]?.[0];
              const descErr = fieldErrors[`deliverables.${idx}.description`]?.[0];
              return (
                <div
                  key={item.key}
                  className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      data-field={idx === 0 ? "deliverables" : `deliverables.${idx}.title`}
                      value={item.title}
                      onChange={(e) => {
                        setDeliverables((prev) =>
                          prev.map((row) =>
                            row.key === item.key ? { ...row, title: e.target.value } : row,
                          ),
                        );
                        clearFieldError("deliverables", `deliverables.${idx}.title`);
                      }}
                      placeholder={`Deliverable #${idx + 1}`}
                      aria-invalid={Boolean(
                        titleErr || (idx === 0 && fieldErrors.deliverables?.length),
                      )}
                      className="h-8 bg-white text-sm"
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        title={idx === 0 ? "Already first deliverable" : "Move deliverable up"}
                        className={idx === 0 ? "inline-flex cursor-not-allowed" : "inline-flex"}
                      >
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
                      </span>
                      <span
                        title={
                          idx === deliverables.length - 1
                            ? "Already last deliverable"
                            : "Move deliverable down"
                        }
                        className={
                          idx === deliverables.length - 1
                            ? "inline-flex cursor-not-allowed"
                            : "inline-flex"
                        }
                      >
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
                      </span>
                      <span
                        title={
                          deliverables.length <= 1
                            ? "At least one deliverable is required"
                            : "Remove deliverable"
                        }
                        className={
                          deliverables.length <= 1
                            ? "inline-flex cursor-not-allowed"
                            : "inline-flex"
                        }
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={deliverables.length <= 1}
                          aria-label="Remove deliverable"
                          onClick={() => {
                            setDeliverables((prev) => prev.filter((row) => row.key !== item.key));
                            clearFieldError("deliverables", `deliverables.${idx}.title`);
                          }}
                        >
                          <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                        </Button>
                      </span>
                    </div>
                  </div>
                  {titleErr && <p className="text-xs text-destructive">{titleErr}</p>}
                  <Input
                    data-field={`deliverables.${idx}.description`}
                    value={item.description}
                    onChange={(e) => {
                      setDeliverables((prev) =>
                        prev.map((row) =>
                          row.key === item.key ? { ...row, description: e.target.value } : row,
                        ),
                      );
                      clearFieldError("deliverables", `deliverables.${idx}.description`);
                    }}
                    placeholder="Optional boundary or acceptance detail..."
                    aria-invalid={Boolean(descErr)}
                    className="h-7 bg-white text-xs text-zinc-600"
                  />
                  {descErr && <p className="text-xs text-destructive">{descErr}</p>}
                </div>
              );
            })}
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
                onClick={() => {
                  setOutOfScope((prev) => [
                    ...prev,
                    { key: makeKey("oos"), title: "", description: "" },
                  ]);
                  clearFieldError("outOfScope");
                }}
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
            {fieldErrors.outOfScope?.[0] && (
              <p className="text-xs font-medium text-destructive">{fieldErrors.outOfScope[0]}</p>
            )}
            {outOfScope.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No exclusions yet. Add items to protect against unpaid scope creep.
              </p>
            ) : (
              outOfScope.map((item, idx) => {
                const titleErr = fieldErrors[`outOfScope.${idx}.title`]?.[0];
                const descErr = fieldErrors[`outOfScope.${idx}.description`]?.[0];
                return (
                  <div
                    key={item.key}
                    className="space-y-2 rounded-lg border border-amber-200/70 bg-white p-3"
                  >
                    <div className="flex items-center gap-2">
                      <Ban className="size-3.5 shrink-0 text-amber-600" />
                      <Input
                        data-field={`outOfScope.${idx}.title`}
                        value={item.title}
                        onChange={(e) => {
                          setOutOfScope((prev) =>
                            prev.map((row) =>
                              row.key === item.key ? { ...row, title: e.target.value } : row,
                            ),
                          );
                          clearFieldError("outOfScope", `outOfScope.${idx}.title`);
                        }}
                        placeholder={`Exclusion #${idx + 1} (e.g. Copywriting or paid ads)`}
                        aria-invalid={Boolean(titleErr)}
                        className="h-8 text-sm"
                      />
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          title={idx === 0 ? "Already first exclusion" : "Move exclusion up"}
                          className={idx === 0 ? "inline-flex cursor-not-allowed" : "inline-flex"}
                        >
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
                        </span>
                        <span
                          title={
                            idx === outOfScope.length - 1
                              ? "Already last exclusion"
                              : "Move exclusion down"
                          }
                          className={
                            idx === outOfScope.length - 1
                              ? "inline-flex cursor-not-allowed"
                              : "inline-flex"
                          }
                        >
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
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          title="Remove exclusion"
                          aria-label="Remove exclusion"
                          onClick={() => {
                            setOutOfScope((prev) => prev.filter((row) => row.key !== item.key));
                            clearFieldError("outOfScope", `outOfScope.${idx}.title`);
                          }}
                        >
                          <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                    {titleErr && <p className="text-xs text-destructive">{titleErr}</p>}
                    <Input
                      data-field={`outOfScope.${idx}.description`}
                      value={item.description}
                      onChange={(e) => {
                        setOutOfScope((prev) =>
                          prev.map((row) =>
                            row.key === item.key ? { ...row, description: e.target.value } : row,
                          ),
                        );
                        clearFieldError("outOfScope", `outOfScope.${idx}.description`);
                      }}
                      placeholder="Optional note (e.g. Quoted separately via change order)"
                      aria-invalid={Boolean(descErr)}
                      className="h-7 text-xs text-zinc-600"
                    />
                    {descErr && <p className="text-xs text-destructive">{descErr}</p>}
                  </div>
                );
              })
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
                onClick={() => {
                  setMilestones((prev) => [
                    ...prev,
                    {
                      key: makeKey("ms"),
                      title: "",
                      amount: "",
                      dueDate: "",
                    },
                  ]);
                  clearFieldError("milestones");
                }}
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
          {milestones.map((m, idx) => {
            const isPaid = m.status === "paid";
            const titleErr = fieldErrors[`milestones.${idx}.title`]?.[0];
            const amountErr = fieldErrors[`milestones.${idx}.amount`]?.[0];
            const dateErr = fieldErrors[`milestones.${idx}.dueDate`]?.[0];

            return (
              <div
                key={m.key}
                className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3"
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_140px_160px_auto] sm:items-center">
                  <div className="flex items-center gap-2">
                    <Input
                      data-field={idx === 0 ? "milestones" : `milestones.${idx}.title`}
                      value={m.title}
                      onChange={(e) => {
                        setMilestones((prev) =>
                          prev.map((row) =>
                            row.key === m.key ? { ...row, title: e.target.value } : row,
                          ),
                        );
                        clearFieldError("milestones", `milestones.${idx}.title`);
                      }}
                      placeholder={`Milestone #${idx + 1} (e.g. Kickoff deposit)`}
                      aria-invalid={Boolean(
                        titleErr || (idx === 0 && fieldErrors.milestones?.length && !amountErr),
                      )}
                      className="h-8 bg-white text-sm"
                    />
                    {isPaid && (
                      <Badge
                        variant="outline"
                        className="shrink-0 border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700"
                      >
                        <Lock className="size-2.5" />
                        Paid
                      </Badge>
                    )}
                  </div>
                  <Input
                    data-field={`milestones.${idx}.amount`}
                    type="number"
                    step="0.01"
                    min="0"
                    value={m.amount}
                    onChange={(e) => {
                      setMilestones((prev) =>
                        prev.map((row) =>
                          row.key === m.key ? { ...row, amount: e.target.value } : row,
                        ),
                      );
                      clearFieldError("milestones", `milestones.${idx}.amount`);
                    }}
                    placeholder="Amount"
                    aria-label="Milestone amount"
                    aria-invalid={Boolean(amountErr)}
                    className="tabular h-8 bg-white text-sm"
                  />
                  <Input
                    data-field={`milestones.${idx}.dueDate`}
                    type="date"
                    value={m.dueDate}
                    onChange={(e) => {
                      setMilestones((prev) =>
                        prev.map((row) =>
                          row.key === m.key ? { ...row, dueDate: e.target.value } : row,
                        ),
                      );
                      clearFieldError("milestones", `milestones.${idx}.dueDate`);
                    }}
                    aria-label="Milestone due date"
                    aria-invalid={Boolean(dateErr)}
                    className="h-8 bg-white text-xs"
                  />
                  <div className="flex items-center justify-end gap-1">
                    <span
                      title={idx === 0 ? "Already first milestone" : "Move milestone up"}
                      className={idx === 0 ? "inline-flex cursor-not-allowed" : "inline-flex"}
                    >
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
                    </span>
                    <span
                      title={
                        idx === milestones.length - 1
                          ? "Already last milestone"
                          : "Move milestone down"
                      }
                      className={
                        idx === milestones.length - 1
                          ? "inline-flex cursor-not-allowed"
                          : "inline-flex"
                      }
                    >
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
                    </span>
                    <span
                      title={
                        isPaid
                          ? "Paid milestones cannot be removed"
                          : milestones.length <= 1
                            ? "At least one milestone is required"
                            : "Remove milestone"
                      }
                      className={isPaid ? "inline-flex cursor-not-allowed" : "inline-flex"}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={milestones.length <= 1 || isPaid}
                        aria-label="Remove milestone"
                        onClick={() => {
                          if (isPaid) return;
                          setMilestones((prev) => prev.filter((row) => row.key !== m.key));
                          clearFieldError(
                            "milestones",
                            `milestones.${idx}.title`,
                            `milestones.${idx}.amount`,
                            `milestones.${idx}.dueDate`,
                          );
                        }}
                      >
                        <Trash2 className="size-3 text-zinc-500 hover:text-destructive" />
                      </Button>
                    </span>
                  </div>
                </div>
                {(titleErr || amountErr || dateErr) && (
                  <p className="text-xs text-destructive">{titleErr || amountErr || dateErr}</p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Submit Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-500">
          <span>
            Drafts remain private. Sending activates the shareable client approval portal.
          </span>
          {isDirty && (
            <Badge
              variant="outline"
              className="border-amber-200 bg-amber-50 text-[11px] font-medium text-amber-800"
            >
              Unsaved changes
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => handleSaveClick(draftSaveTarget)}
          >
            {isPending && submittingAs === draftSaveTarget ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Saving…
              </>
            ) : (
              "Save"
            )}
          </Button>

          {draftSaveTarget === "draft" && (
            <Button type="button" disabled={isPending} onClick={() => handleSaveClick("sent")}>
              {isPending && submittingAs === "sent" ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Send className="size-3.5" />
                  Send to client
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
