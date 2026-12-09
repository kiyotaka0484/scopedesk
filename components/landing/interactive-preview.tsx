"use client";

import { useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { ChangeOrderStatusBadge, ProjectStatusBadge } from "@/components/project/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format";
import type { ChangeOrderStatus } from "@/types/database";

const INITIAL_DELIVERABLES = [
  { id: "d1", title: "Brand discovery workshop & positioning brief", done: true },
  { id: "d2", title: "Primary, secondary & icon mark logo suite", done: true },
  { id: "d3", title: "Color & typography system (WCAG AA)", done: false },
  { id: "d4", title: "40-page brand guidelines PDF + Figma file", done: false },
];

const OUT_OF_SCOPE = [
  "Packaging & retail bag dielines",
  "Marketing website design or development",
  "Product photography or print management",
];

const BASE_AMOUNT = 12500;
const CHANGE_ORDER_AMOUNT = 1850;

export function InteractivePreview() {
  const [deliverables, setDeliverables] = useState(INITIAL_DELIVERABLES);
  const [signedBy, setSignedBy] = useState<string | null>(null);
  const [signerInput, setSignerInput] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [coStatus, setCoStatus] = useState<ChangeOrderStatus>("pending");
  const [activeTab, setActiveTab] = useState("scope");

  const doneCount = deliverables.filter((d) => d.done).length;
  const totalAmount = BASE_AMOUNT + (coStatus === "approved" ? CHANGE_ORDER_AMOUNT : 0);
  const projectStatus = signedBy ? "approved" : "sent";

  function toggleDeliverable(id: string) {
    setDeliverables((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    );
  }

  function handleSign(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = signerInput.trim();
    if (!agreed || trimmed.length < 2) return;
    setSignedBy(trimmed);
  }

  function handleReset() {
    setDeliverables(INITIAL_DELIVERABLES);
    setSignedBy(null);
    setSignerInput("");
    setAgreed(false);
    setCoStatus("pending");
    setActiveTab("scope");
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      {/* Browser chrome */}
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-zinc-300" />
          <span className="size-2.5 rounded-full bg-zinc-300" />
          <span className="size-2.5 rounded-full bg-zinc-300" />
        </div>

        <div className="flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1 font-mono text-[11px] text-zinc-500">
          <Lock className="size-3 text-emerald-600" />
          <span>scopedesk.app/p/northwind-brand-refresh</span>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900"
        >
          <RotateCcw className="size-3" />
          <span className="hidden sm:inline">Reset preview</span>
        </button>
      </div>

      {/* Proposal Header */}
      <div className="border-b border-zinc-200/80 px-5 py-5 sm:px-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-zinc-500">
                Northstar Studio → Northwind Coffee Co.
              </span>
              <ProjectStatusBadge status={projectStatus} />
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-zinc-950">
              Brand Identity Refresh
            </h3>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-2 sm:text-right">
            <p className="text-[11px] font-medium text-zinc-500">Live contract total</p>
            <p className="tabular text-xl font-semibold text-zinc-950">
              {formatCurrency(totalAmount, "USD")}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Tabs */}
      <div className="p-5 sm:p-7">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
          <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-grid">
            <TabsTrigger value="scope">1. Scope &amp; Shield</TabsTrigger>
            <TabsTrigger value="approval">2. Client Approval</TabsTrigger>
            <TabsTrigger value="change-order">3. Change Order</TabsTrigger>
          </TabsList>

          <TabsContent value="scope" className="grid gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
                  <CheckCircle2 className="size-4 text-primary" />
                  Deliverables
                </p>
                <span className="tabular text-xs text-zinc-500">
                  {doneCount}/{deliverables.length} complete
                </span>
              </div>
              <div className="space-y-2.5">
                {deliverables.map((item) => (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-zinc-100 bg-zinc-50/60 p-2.5 text-sm transition-colors hover:bg-zinc-100/70"
                  >
                    <Checkbox
                      checked={item.done}
                      onCheckedChange={() => toggleDeliverable(item.id)}
                      className="mt-0.5"
                    />
                    <span
                      className={
                        item.done ? "text-zinc-400 line-through" : "font-medium text-zinc-800"
                      }
                    >
                      {item.title}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
                <ShieldCheck className="size-4 text-amber-600" />
                Out-of-Scope Shield
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                Explicitly excluded from the {formatCurrency(BASE_AMOUNT, "USD")} base fee:
              </p>
              <ul className="mt-3 space-y-2.5">
                {OUT_OF_SCOPE.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 rounded-lg border border-amber-200/60 bg-white px-3 py-2 text-sm text-zinc-800"
                  >
                    <Ban className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </TabsContent>

          <TabsContent value="approval">
            {signedBy ? (
              <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Lock className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">
                      Proposal signed &amp; scope locked
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-800">
                      Signed by <strong>{signedBy}</strong> · Deliverables and exclusions are now
                      frozen. Try switching to the <strong>Change Order</strong> tab next.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("change-order")}
                >
                  Test change order
                </Button>
              </div>
            ) : (
              <form
                onSubmit={handleSign}
                className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/50 p-5"
              >
                <div>
                  <p className="text-sm font-semibold text-zinc-950">
                    Electronic Scope Sign-Off
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    Clients review included items and exclusions, type their name, and lock the
                    scope in 10 seconds — no account required.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="preview-signer"
                      className="text-xs font-medium text-zinc-700"
                    >
                      Client full name
                    </label>
                    <Input
                      id="preview-signer"
                      value={signerInput}
                      onChange={(e) => setSignerInput(e.target.value)}
                      placeholder="e.g. Maya Chen"
                      className="h-9 bg-white"
                      required
                      minLength={2}
                    />
                  </div>
                  <span
                    title={
                      !agreed || signerInput.trim().length < 2
                        ? "Type your full name and check the consent box below to sign"
                        : undefined
                    }
                    className={
                      !agreed || signerInput.trim().length < 2
                        ? "inline-flex cursor-not-allowed"
                        : "inline-flex"
                    }
                  >
                    <Button type="submit" disabled={!agreed || signerInput.trim().length < 2}>
                      <Lock className="size-3.5" />
                      Sign &amp; Lock Scope
                    </Button>
                  </span>
                </div>

                <p className="text-[11px] text-zinc-500">
                  By typing your name you agree this is your electronic signature.
                </p>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-600">
                  <Checkbox
                    checked={agreed}
                    onCheckedChange={(v) => setAgreed(Boolean(v))}
                  />
                  <span>
                    I approve the deliverables, out-of-scope boundaries, and{" "}
                    <span className="tabular font-semibold text-zinc-900">
                      {formatCurrency(BASE_AMOUNT, "USD")}
                    </span>{" "}
                    base fee.
                  </span>
                </label>
              </form>
            )}
          </TabsContent>

          <TabsContent value="change-order">
            <div className="rounded-xl border border-zinc-200 p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-zinc-950">
                      Seasonal packaging label set
                    </p>
                    <ChangeOrderStatusBadge status={coStatus} />
                  </div>
                  <p className="max-w-xl text-xs leading-relaxed text-zinc-600">
                    Client asked for 4 seasonal coffee bag labels after kickoff. Because packaging is
                    on the Out-of-Scope Shield, ScopeDesk turns it into a clean one-click add-on.
                  </p>
                </div>

                <div className="shrink-0 sm:text-right">
                  <p className="tabular text-base font-semibold text-zinc-950">
                    +{formatCurrency(CHANGE_ORDER_AMOUNT, "USD")}
                  </p>
                  <p className="tabular text-xs text-zinc-500">+6 business days</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-4">
                {coStatus === "pending" ? (
                  <>
                    <Button type="button" size="sm" onClick={() => setCoStatus("approved")}>
                      <Sparkles className="size-3.5" />
                      Approve Change Order (+{formatCurrency(CHANGE_ORDER_AMOUNT, "USD")})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setCoStatus("rejected")}
                    >
                      Decline
                    </Button>
                  </>
                ) : (
                  <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
                    <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800">
                      <Check className="size-3.5 text-emerald-600" />
                      {coStatus === "approved"
                        ? "Approved — notice the live contract total above jumped to $14,350.00."
                        : "Declined — original $12,500.00 contract total preserved."}
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => setCoStatus("pending")}
                    >
                      Reset decision
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
