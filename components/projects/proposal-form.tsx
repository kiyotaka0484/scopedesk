"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertCircle, LayoutTemplate, Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { createProjectAction, updateProjectAction } from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { AiScopeDrafterModal } from "@/components/projects/ai-scope-drafter-modal";
import { MilestonesEditor } from "@/components/projects/proposal-form/milestones-editor";
import { ProposalConfirmDialogs } from "@/components/projects/proposal-form/proposal-confirm-dialogs";
import { ProposalDetailsCard } from "@/components/projects/proposal-form/proposal-details-card";
import { ScopeItemsEditor } from "@/components/projects/proposal-form/scope-items-editor";
import { useUnsavedChangesGuard } from "@/components/projects/proposal-form/use-unsaved-changes-guard";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import {
  buildInitialDeliverables,
  buildInitialMilestones,
  buildInitialOutOfScope,
  buildProposalPayload,
  calculateMilestonesTotal,
  countPopulatedMilestones,
  makeDraftRowKey,
  mergeMilestonesPreservingPaid,
  resolveProposalCurrency,
  serializeProposalDraft,
  type MilestoneDraftRow,
  type ProposalInitialValues,
  type ScopeDraftRow,
} from "@/lib/proposal-form-helpers";
import { STARTER_TEMPLATES, type StarterTemplate } from "@/lib/starter-templates";
import {
  indexedFieldErrorsFrom,
  proposalInputSchema,
  type DraftedScope,
  type FieldErrors,
  type ProposalInput,
  type SupportedCurrency,
} from "@/lib/validations";

export type { ProposalInitialValues };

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

  const [title, setTitle] = useState(initial?.title ?? "");
  const [clientName, setClientName] = useState(initial?.clientName ?? "");
  const [clientEmail, setClientEmail] = useState(initial?.clientEmail ?? "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [currency, setCurrency] = useState<SupportedCurrency>(() =>
    resolveProposalCurrency(initial?.currency, defaultCurrency),
  );

  const [deliverables, setDeliverables] = useState<ScopeDraftRow[]>(() =>
    buildInitialDeliverables(initial),
  );
  const [outOfScope, setOutOfScope] = useState<ScopeDraftRow[]>(() =>
    buildInitialOutOfScope(initial),
  );
  const [milestones, setMilestones] = useState<MilestoneDraftRow[]>(() =>
    buildInitialMilestones(initial),
  );

  const draftState = useMemo(
    () => ({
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

  const currentSnapshot = useMemo(() => serializeProposalDraft(draftState), [draftState]);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => currentSnapshot);
  const isDirty = currentSnapshot !== savedSnapshot;

  const { pendingNavHref, clearPendingNav, setBypassGuard } = useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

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
      const candidates = root.querySelectorAll<HTMLElement>("[data-field]");
      for (const el of candidates) {
        const field = el.dataset.field;
        if (field && errorKeys.includes(field)) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          if (typeof el.focus === "function") el.focus({ preventScroll: true });
          return;
        }
      }

      const fallback = root.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (fallback) {
        fallback.scrollIntoView({ behavior: "smooth", block: "center" });
        if (typeof fallback.focus === "function") fallback.focus({ preventScroll: true });
      }
    });
  }, []);

  const totalAmount = useMemo(() => calculateMilestonesTotal(milestones), [milestones]);
  const nonEmptyMilestonesCount = useMemo(
    () => countPopulatedMilestones(milestones),
    [milestones],
  );

  function validateClientPayload(targetStatus: "draft" | "sent"): ProposalInput | null {
    const payload = buildProposalPayload(draftState, targetStatus);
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

  function applyStructuredScope(input: {
    title: string;
    clientName?: string;
    summary: string;
    deliverables: { title: string; description?: string | null }[];
    outOfScope: { title: string; description?: string | null }[];
    milestones: { title: string; amount: number; dueDate?: string | null }[];
  }) {
    setTitle(input.title);
    if (input.clientName !== undefined) setClientName(input.clientName);
    setSummary(input.summary);
    setDeliverables(
      input.deliverables.map((d) => ({
        key: makeDraftRowKey("del"),
        title: d.title,
        description: d.description ?? "",
      })),
    );
    setOutOfScope(
      input.outOfScope.map((o) => ({
        key: makeDraftRowKey("oos"),
        title: o.title,
        description: o.description ?? "",
      })),
    );
    setMilestones((prev) => mergeMilestonesPreservingPaid(prev, input.milestones));
    setFieldErrors({});
  }

  function applyDraftedScope(draft: DraftedScope) {
    applyStructuredScope(draft);
  }

  function applyStarterTemplate(template: StarterTemplate) {
    applyStructuredScope(template.build());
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

  function executeSave(targetStatus: "draft" | "sent", validatedPayload?: ProposalInput) {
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
        setBypassGuard(true);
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
          setBypassGuard(false);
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

      <ProposalConfirmDialogs
        sendConfirmOpen={sendConfirmOpen}
        onSendConfirmOpenChange={setSendConfirmOpen}
        zeroTotalSaveOpen={zeroTotalSaveOpen}
        onZeroTotalSaveOpenChange={setZeroTotalSaveOpen}
        pendingNavHref={pendingNavHref}
        onClearPendingNav={clearPendingNav}
        onDiscardNavigation={(targetHref) => {
          setBypassGuard(true);
          clearPendingNav();
          onDirtyChange?.(false);
          router.push(targetHref);
        }}
        clientName={clientName}
        clientEmail={clientEmail}
        totalAmount={totalAmount}
        currency={currency}
        milestoneCount={nonEmptyMilestonesCount}
        isPending={isPending}
        submittingAs={submittingAs}
        draftSaveTarget={draftSaveTarget}
        onConfirmSend={() => executeSave("sent")}
        onConfirmZeroSave={() => executeSave(draftSaveTarget)}
      />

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

      <ProposalDetailsCard
        title={title}
        currency={currency}
        clientName={clientName}
        clientEmail={clientEmail}
        summary={summary}
        fieldErrors={fieldErrors}
        onTitleChange={setTitle}
        onCurrencyChange={setCurrency}
        onClientNameChange={setClientName}
        onClientEmailChange={setClientEmail}
        onSummaryChange={setSummary}
        clearFieldError={clearFieldError}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <ScopeItemsEditor
          variant="deliverables"
          items={deliverables}
          setItems={setDeliverables}
          fieldErrors={fieldErrors}
          clearFieldError={clearFieldError}
        />
        <ScopeItemsEditor
          variant="outOfScope"
          items={outOfScope}
          setItems={setOutOfScope}
          fieldErrors={fieldErrors}
          clearFieldError={clearFieldError}
        />
      </div>

      <MilestonesEditor
        milestones={milestones}
        setMilestones={setMilestones}
        totalAmount={totalAmount}
        currency={currency}
        fieldErrors={fieldErrors}
        clearFieldError={clearFieldError}
      />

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
