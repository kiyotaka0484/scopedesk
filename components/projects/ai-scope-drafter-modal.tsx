"use client";

import { useState } from "react";
import { Ban, CheckCircle2, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/format";
import type { DraftedScope } from "@/lib/validations";

const SAMPLE_BRIEFS = [
  {
    label: "Website Redesign Email",
    text: `Hi team — we're Lumen Health Clinic and need to redesign our marketing website on Next.js with a CMS our staff can edit. Main goal is doubling online appointment bookings. Budget is around $16,000. We already have copy for ~10 pages. Please note we don't need a patient portal or paid ads right now — those will be Phase 2 later this year. Thanks, Dr. Priya Nair`,
  },
  {
    label: "Brand Refresh Slack Note",
    text: `Client: Harbor Roasters\nHey! Looking for a full brand identity refresh ahead of our Q3 cafe launch: new logo suite, color/typography system, and brand guidelines doc. Budget ~$9,500. Let's keep packaging dielines and website design out of scope for now so we hit our launch date.`,
  },
];

type DraftApiResponse =
  | {
      ok: true;
      mode: "live_llm" | "demo_template";
      provider: string;
      notice?: string;
      data: DraftedScope;
    }
  | {
      ok: false;
      error: string;
    };

export function AiScopeDrafterModal({
  currency,
  isDemo = false,
  onApply,
}: {
  currency: string;
  isDemo?: boolean;
  onApply: (draft: DraftedScope) => void;
}) {
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    mode: "live_llm" | "demo_template";
    provider: string;
    data: DraftedScope;
  } | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (brief.trim().length < 15) {
      toast.error("Paste at least a sentence or two from the client brief.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/ai/draft-scope", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief, currency }),
      });
      const json = (await res.json()) as DraftApiResponse;
      if (!res.ok || !json.ok) {
        toast.error(!json.ok ? json.error : "Could not generate structured scope.");
        return;
      }

      setResult({ mode: json.mode, provider: json.provider, data: json.data });
      if (json.notice) {
        toast.info(json.notice);
      } else {
        toast.success("Structured scope drafted.");
      }
    } catch {
      toast.error("Network error while drafting scope.");
    } finally {
      setLoading(false);
    }
  }

  function handleApply() {
    if (!result) return;
    onApply(result.data);
    setOpen(false);
    toast.success("Drafted scope applied to proposal.");
  }

  const draftedTotal = result
    ? result.data.milestones.reduce((sum, m) => sum + Number(m.amount), 0)
    : 0;

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Sparkles className="size-3.5 text-primary" />
        AI Scope Drafter
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              Paste Client Brief
            </DialogTitle>
            <DialogDescription>
              Turn a messy client email or Slack message into structured deliverables, an
              explicit Out-of-Scope Shield, and payment milestones.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="ai-client-brief" className="text-xs font-medium">
                  Client email, call notes, or brief
                </Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-zinc-400">Try sample:</span>
                  {SAMPLE_BRIEFS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => {
                        setBrief(sample.text);
                        setResult(null);
                      }}
                      className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <Textarea
                id="ai-client-brief"
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                rows={5}
                placeholder="Paste the client's message here (e.g. goals, budget, deliverables, and things to defer to Phase 2)..."
                required
                minLength={15}
                maxLength={8000}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button type="submit" size="sm" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Generating scope...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5" />
                    Generate Structured Scope
                  </>
                )}
              </Button>

              {result && (
                <Badge
                  variant="outline"
                  className={
                    result.mode === "live_llm"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }
                >
                  {result.mode === "live_llm"
                    ? `Live AI (${result.provider})`
                    : "Smart template draft — review and edit before sending"}
                </Badge>
              )}
            </div>
          </form>

          {result && (
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
              {isDemo && result.mode === "demo_template" && (
                <details className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600">
                  <summary className="cursor-pointer font-medium text-zinc-800 select-none">
                    For buyers: enabling live AI drafting
                  </summary>
                  <p className="mt-1.5 leading-relaxed">
                    This sandbox uses ScopeDesk&apos;s built-in smart template engine so the demo
                    works instantly without external API usage. When deploying your own instance,
                    connect an OpenAI or Gemini key using the AI provider section in the README to
                    switch automatically to live LLM drafting.
                  </p>
                </details>
              )}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200/80 pb-3">
                <div>
                  <p className="text-xs font-medium text-zinc-500">
                    Client: {result.data.clientName}
                  </p>
                  <p className="text-sm font-semibold text-zinc-950">{result.data.title}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-zinc-500">Suggested total</p>
                  <p className="tabular text-base font-semibold text-zinc-950">
                    {formatCurrency(draftedTotal, currency)}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-zinc-600">{result.data.summary}</p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200 bg-white p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                    <CheckCircle2 className="size-3.5 text-primary" />
                    Deliverables
                    {result.data.deliverables.length > 0 && ` (${result.data.deliverables.length})`}
                  </p>
                  <ul className="space-y-1.5 text-xs text-zinc-700">
                    {result.data.deliverables.map((d, i) => (
                      <li key={i} className="leading-snug">
                        • {d.title}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                    <ShieldCheck className="size-3.5 text-amber-600" />
                    Out-of-Scope Shield
                    {result.data.outOfScope.length > 0 && ` (${result.data.outOfScope.length})`}
                  </p>
                  <ul className="space-y-1.5 text-xs text-zinc-700">
                    {result.data.outOfScope.map((o, i) => (
                      <li key={i} className="flex items-start gap-1.5 leading-snug">
                        <Ban className="mt-0.5 size-3 shrink-0 text-amber-600" />
                        <span>{o.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <span
              title={!result ? "Generate a structured scope draft first" : undefined}
              className={!result ? "inline-flex cursor-not-allowed" : "inline-flex"}
            >
              <Button type="button" disabled={!result} onClick={handleApply}>
                Apply to Proposal
              </Button>
            </span>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
