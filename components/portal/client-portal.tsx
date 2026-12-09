"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Ban,
  Calendar,
  CheckCircle2,
  Circle,
  Copy,
  FilePlus2,
  Loader2,
  Lock,
  Printer,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import {
  ChangeOrderStatusBadge,
  MilestoneStatusBadge,
  ProjectStatusBadge,
} from "@/components/project/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatUtcTimestamp,
  pluralize,
} from "@/lib/format";
import { approvedExtraDays, contractTotal, deliverableProgress } from "@/lib/projects";
import type { ApiResult, PortalSignatureEvent, PublicProject } from "@/types/portal";

export function ClientPortal({ initialData }: { initialData: PublicProject }) {
  const router = useRouter();
  const [data, setData] = useState<PublicProject>(initialData);

  // Proposal signature state
  const [signerName, setSignerName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [signing, setSigning] = useState(false);

  // Change order decision state (per pending agency CO)
  const [coSignerNames, setCoSignerNames] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);

  // Client change request form state
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqName, setReqName] = useState(initialData.project.approved_by_name ?? "");
  const [reqTitle, setReqTitle] = useState("");
  const [reqDescription, setReqDescription] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const { project, agency, scope_items, milestones, change_orders } = data;
  const signatureEvents: PortalSignatureEvent[] = data.signature_events ?? [];
  const deliverables = scope_items.filter((s) => s.type === "deliverable");
  const outOfScope = scope_items.filter((s) => s.type === "out_of_scope");
  const progress = deliverableProgress(scope_items);
  const total = contractTotal(project.total_amount, change_orders);
  const approvedExtras = total - Number(project.total_amount);
  const extraDays = approvedExtraDays(change_orders);
  const agencyDisplayName = agency.agency_name || agency.full_name || "Agency Partner";
  const brandColor = agency.brand_color || "#4f46e5";

  async function handleApproveProposal(e: React.FormEvent) {
    e.preventDefault();
    if (!agreed) {
      toast.error("Please confirm you accept the included and out-of-scope items.");
      return;
    }

    setSigning(true);
    try {
      const res = await fetch(`/api/portal/${project.public_slug}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signerName, agreed: true }),
      });
      const json = (await res.json()) as ApiResult<{
        status: "approved";
        approved_by_name: string;
        approved_at: string;
        locked_at: string;
        signed_document_hash: string | null;
      }>;

      if (!res.ok || !json.ok || !json.data) {
        const fieldErr = !json.ok ? Object.values(json.fieldErrors ?? {})[0]?.[0] : undefined;
        toast.error(fieldErr || (!json.ok ? json.error : "Unable to sign proposal."));
        return;
      }

      setData((prev) => ({
        ...prev,
        project: {
          ...prev.project,
          status: json.data!.status,
          approved_by_name: json.data!.approved_by_name,
          approved_at: json.data!.approved_at,
          locked_at: json.data!.locked_at,
          signed_document_hash: json.data!.signed_document_hash,
        },
        signature_events: json.signatureEvent
          ? [...(prev.signature_events ?? []), json.signatureEvent]
          : (prev.signature_events ?? []),
      }));
      setReqName(json.data.approved_by_name);
      router.refresh();
      toast.success("Proposal signed and scope locked.");
    } catch {
      toast.error("Network error while recording signature.");
    } finally {
      setSigning(false);
    }
  }

  async function handleChangeOrderDecision(orderId: string, decision: "approved" | "rejected") {
    const name = (coSignerNames[orderId] ?? "").trim();
    if (name.length < 2) {
      toast.error("Type your full name before approving or declining this change order.");
      return;
    }

    setDecidingId(orderId);
    try {
      const res = await fetch(
        `/api/portal/${project.public_slug}/change-orders/${orderId}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, signerName: name }),
        },
      );
      const json = (await res.json()) as ApiResult<PublicProject["change_orders"][number]>;

      if (!res.ok || !json.ok || !json.data) {
        const fieldErr = !json.ok ? Object.values(json.fieldErrors ?? {})[0]?.[0] : undefined;
        toast.error(fieldErr || (!json.ok ? json.error : "Could not record decision."));
        return;
      }

      setData((prev) => ({
        ...prev,
        change_orders: prev.change_orders.map((co) => (co.id === orderId ? json.data! : co)),
        milestones:
          json.milestone && !prev.milestones.some((m) => m.id === json.milestone!.id)
            ? [...prev.milestones, json.milestone]
            : prev.milestones,
        signature_events: json.signatureEvent
          ? [...(prev.signature_events ?? []), json.signatureEvent]
          : (prev.signature_events ?? []),
      }));
      router.refresh();
      toast.success(
        decision === "approved"
          ? "Change order approved and added to contract total and payment schedule."
          : "Change order declined.",
      );
    } catch {
      toast.error("Network error while updating change order.");
    } finally {
      setDecidingId(null);
    }
  }

  async function handleSubmitChangeRequest(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingRequest(true);
    try {
      const res = await fetch(`/api/portal/${project.public_slug}/change-orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requesterName: reqName,
          title: reqTitle,
          description: reqDescription,
        }),
      });
      const json = (await res.json()) as ApiResult<PublicProject["change_orders"][number]>;

      if (!res.ok || !json.ok || !json.data) {
        const fieldErr = !json.ok ? Object.values(json.fieldErrors ?? {})[0]?.[0] : undefined;
        toast.error(fieldErr || (!json.ok ? json.error : "Could not submit change request."));
        return;
      }

      setData((prev) => ({
        ...prev,
        change_orders: [json.data!, ...prev.change_orders],
      }));
      setReqTitle("");
      setReqDescription("");
      setShowRequestForm(false);
      router.refresh();
      toast.success("Change request sent to the agency for quoting.");
    } catch {
      toast.error("Network error while submitting change request.");
    } finally {
      setSubmittingRequest(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-50/70 print:bg-white">
      <div className="h-1.5 w-full" style={{ backgroundColor: brandColor }} />

      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="size-3 rounded-full"
              style={{ backgroundColor: brandColor }}
            />
            <span className="text-sm font-semibold text-zinc-950">{agencyDisplayName}</span>
            <span className="hidden text-xs text-zinc-400 sm:inline">· Client Portal</span>
          </div>
          <div className="flex items-center gap-2">
            <ProjectStatusBadge status={project.status} />
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => window.print()}
              className="no-print"
            >
              <Printer className="size-3.5" />
              <span className="hidden sm:inline">Download / Print Scope PDF</span>
              <span className="sm:hidden">PDF</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 print:space-y-4 print:px-0 print:py-4">
        {/* Print-only document stamp */}
        <div className="hidden border-b border-zinc-200 pb-3 text-[11px] text-zinc-500 print:flex print:items-center print:justify-between">
          <span>
            ScopeDesk Scope &amp; Approval Record · Ref: {project.public_slug}
          </span>
          <span>Issued by {agencyDisplayName}</span>
        </div>

        {/* Summary Header */}
        <Card className="print-avoid-break border-zinc-200/90 bg-white shadow-xs print:shadow-none">
          <CardContent className="p-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">
                  Prepared for {project.client_name}
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
                  {project.title}
                </h1>
                {project.summary && (
                  <p className="max-w-2xl text-sm leading-relaxed text-zinc-600">
                    {project.summary}
                  </p>
                )}
              </div>

              <div className="shrink-0 rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3 text-left sm:min-w-52 sm:text-right">
                <p className="text-xs font-medium text-zinc-500">
                  {approvedExtras > 0 ? "Revised contract total" : "Contract total"}
                </p>
                <p className="tabular mt-0.5 text-2xl font-semibold tracking-tight text-zinc-950">
                  {formatCurrency(total, project.currency)}
                </p>
                {approvedExtras > 0 && (
                  <p className="tabular mt-1 text-[11px] text-zinc-500">
                    Base {formatCurrency(project.total_amount, project.currency)} +{" "}
                    {formatCurrency(approvedExtras, project.currency)} extras
                  </p>
                )}
                {extraDays > 0 && (
                  <p className="tabular mt-0.5 text-[11px] text-zinc-500">
                    Includes +{pluralize(extraDays, "approved day")}
                  </p>
                )}
              </div>
            </div>

            {project.locked_at && project.approved_by_name && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
                <div className="flex items-center gap-2">
                  <Lock className="size-4 shrink-0 text-emerald-700" />
                  <span>
                    Scope signed &amp; locked by{" "}
                    <strong className="font-semibold">{project.approved_by_name}</strong> on{" "}
                    {formatDateTime(project.approved_at)}
                  </span>
                </div>
                <span className="font-medium text-emerald-700">Scope-Creep Shield Active</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Deliverables + Out of Scope */}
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
              <CardDescription>
                Items explicitly covered in the agreed project fee.
              </CardDescription>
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
                Excluded from this agreement. Anything listed below requires a separate paid
                change order before work begins.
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

        {/* Payment Milestones */}
        <Card className="print-avoid-break border-zinc-200/90 bg-white shadow-xs print:shadow-none">
          <CardHeader className="border-b border-zinc-100 pb-4">
            <CardTitle className="text-base font-semibold text-zinc-950">
              Payment Milestones
            </CardTitle>
            <CardDescription>
              Schedule of payments tied to project progress.
            </CardDescription>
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
                        {formatCurrency(m.amount, project.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Scope Approval Signature Card (when sent) */}
        {project.status === "sent" && (
          <Card className="no-print border-primary/30 bg-white shadow-xs ring-2 ring-primary/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                <Lock className="size-4 text-primary" />
                Approve &amp; Lock Proposal Scope
              </CardTitle>
              <CardDescription>
                Signing confirms the deliverables, exclusions, and payment schedule above. Once
                locked, additions are handled as transparent change orders.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleApproveProposal} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="portal-signer-name">Your full name (electronic signature)</Label>
                  <Input
                    id="portal-signer-name"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="e.g. Maya Chen"
                    required
                    minLength={2}
                    maxLength={160}
                    className="h-9 max-w-md"
                  />
                  <p className="text-xs text-zinc-500">
                    By typing your name you agree this is your electronic signature.
                  </p>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-zinc-700">
                  <Checkbox
                    checked={agreed}
                    onCheckedChange={(checked) => setAgreed(Boolean(checked))}
                    className="mt-0.5"
                  />
                  <span>
                    I agree to the deliverables and out-of-scope exclusions for the{" "}
                    <span className="tabular font-semibold text-zinc-950">
                      {formatCurrency(project.total_amount, project.currency)}
                    </span>{" "}
                    base fee, and authorize work to begin.
                  </span>
                </label>

                <span
                  title={
                    !agreed || signerName.trim().length < 2
                      ? "Type your full name and check the agreement box above to sign"
                      : undefined
                  }
                  className={
                    !agreed || signerName.trim().length < 2
                      ? "inline-flex cursor-not-allowed"
                      : "inline-flex"
                  }
                >
                  <Button
                    type="submit"
                    disabled={signing || !agreed || signerName.trim().length < 2}
                    className="h-9 px-5 font-medium"
                  >
                    {signing ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Recording signature...
                      </>
                    ) : (
                      <>
                        <Lock className="size-4" />
                        Approve &amp; Lock Scope
                      </>
                    )}
                  </Button>
                </span>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Change Orders */}
        <Card className="print-avoid-break border-zinc-200/90 bg-white shadow-xs print:shadow-none">
          <CardHeader className="border-b border-zinc-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-semibold text-zinc-950">
                  Change Orders
                </CardTitle>
                <CardDescription>
                  Additions or revisions requested outside the locked scope.
                </CardDescription>
              </div>

              {project.status === "approved" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowRequestForm((v) => !v)}
                  className="no-print"
                >
                  <FilePlus2 className="size-3.5" />
                  {showRequestForm ? "Cancel request" : "Request Additional Work (Change Order)"}
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            {showRequestForm && project.status === "approved" && (
              <form
                onSubmit={handleSubmitChangeRequest}
                className="no-print space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4"
              >
                <p className="text-sm font-medium text-zinc-900">
                  Request an out-of-scope addition
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="req-name" className="text-xs">
                      Your name
                    </Label>
                    <Input
                      id="req-name"
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      placeholder="Maya Chen"
                      required
                      minLength={2}
                      className="h-8 bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="req-title" className="text-xs">
                      Short title
                    </Label>
                    <Input
                      id="req-title"
                      value={reqTitle}
                      onChange={(e) => setReqTitle(e.target.value)}
                      placeholder="e.g. Add Spanish translation pages"
                      required
                      minLength={3}
                      className="h-8 bg-white"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="req-desc" className="text-xs">
                    What would you like added?
                  </Label>
                  <Textarea
                    id="req-desc"
                    value={reqDescription}
                    onChange={(e) => setReqDescription(e.target.value)}
                    placeholder="Describe the extra deliverables or revisions so the agency can quote cost and timeline."
                    required
                    minLength={10}
                    rows={3}
                    className="bg-white"
                  />
                </div>
                <Button type="submit" size="sm" disabled={submittingRequest}>
                  {submittingRequest ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    "Submit Change Request"
                  )}
                </Button>
              </form>
            )}

            {change_orders.length === 0 ? (
              <p className="py-2 text-sm text-zinc-500">
                No change orders yet. Everything stays within the original scope.
              </p>
            ) : (
              <div className="space-y-3">
                {change_orders.map((co) => {
                  const awaitingClientDecision =
                    project.status === "approved" &&
                    co.status === "pending" &&
                    co.requested_by === "agency";
                  const awaitingAgencyQuote =
                    co.status === "pending" && co.requested_by === "client";

                  return (
                    <div
                      key={co.id}
                      className="rounded-xl border border-zinc-200 bg-white p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-zinc-950">{co.title}</p>
                            <ChangeOrderStatusBadge
                              status={co.status}
                              awaitingQuote={awaitingAgencyQuote}
                            />
                            {co.supersedes_id && (
                              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                                Revised quote
                              </span>
                            )}
                          </div>
                          {co.description && (
                            <p className="text-xs leading-relaxed text-zinc-600">
                              {co.description}
                            </p>
                          )}
                          <p className="text-[11px] text-zinc-400">
                            {co.requested_by === "client"
                              ? `Requested by ${co.requester_name || "client"}`
                              : "Proposed by agency"}{" "}
                            · {formatDateTime(co.created_at)}
                            {co.approved_by_name &&
                              ` · ${co.status === "approved" ? "Approved" : "Declined"} by ${co.approved_by_name}`}
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="tabular text-sm font-semibold text-zinc-950">
                            {awaitingAgencyQuote
                              ? "Quote pending"
                              : `+${formatCurrency(co.added_amount, project.currency)}`}
                          </p>
                          {co.added_days > 0 && (
                            <p className="tabular text-xs text-zinc-500">
                              +{pluralize(co.added_days, "day")}
                            </p>
                          )}
                        </div>
                      </div>

                      {awaitingClientDecision && (
                        <div className="no-print mt-4 space-y-2 border-t border-zinc-100 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              value={coSignerNames[co.id] ?? ""}
                              onChange={(e) =>
                                setCoSignerNames((prev) => ({ ...prev, [co.id]: e.target.value }))
                              }
                              placeholder="Type your full name to confirm"
                              aria-label="Full name to approve or decline change order"
                              required
                              minLength={2}
                              className="h-8 max-w-60 text-xs"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={
                                decidingId === co.id ||
                                (coSignerNames[co.id] ?? "").trim().length < 2
                              }
                              title={
                                (coSignerNames[co.id] ?? "").trim().length < 2
                                  ? "Type your full name first to approve"
                                  : undefined
                              }
                              onClick={() => handleChangeOrderDecision(co.id, "approved")}
                            >
                              {decidingId === co.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="size-3.5" />
                              )}
                              Approve (+{formatCurrency(co.added_amount, project.currency)})
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={
                                decidingId === co.id ||
                                (coSignerNames[co.id] ?? "").trim().length < 2
                              }
                              title={
                                (coSignerNames[co.id] ?? "").trim().length < 2
                                  ? "Type your full name first to decline"
                                  : undefined
                              }
                              onClick={() => handleChangeOrderDecision(co.id, "rejected")}
                            >
                              Decline
                            </Button>
                          </div>
                          <p className="text-[11px] text-zinc-500">
                            Type your full name above to record your approval or decline decision.
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Printable Audit-Grade Signature Certificate */}
        {project.locked_at && project.approved_by_name && (
          <Card className="print-avoid-break border-zinc-200/90 bg-white shadow-xs print:shadow-none">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                    <ShieldCheck className="size-4 text-emerald-600" />
                    Signature Certificate
                  </CardTitle>
                  <CardDescription>
                    Timestamped SHA-256 audit record of the signed scope and subsequent change-order
                    decisions.
                  </CardDescription>
                </div>
                {project.signed_document_hash ? (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    SHA-256 Verified
                  </span>
                ) : (
                  <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
                    Signature Recorded
                  </span>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3">
                  <p className="font-medium text-zinc-500">Signed by</p>
                  <p className="mt-0.5 text-sm font-semibold text-zinc-950">
                    {project.approved_by_name}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3">
                  <p className="font-medium text-zinc-500">Signed timestamp (UTC)</p>
                  <p className="tabular mt-0.5 text-sm font-semibold text-zinc-950">
                    {formatUtcTimestamp(project.approved_at)}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-zinc-500">Canonical Scope Document Hash (SHA-256)</p>
                  {project.signed_document_hash && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="no-print h-6 text-[11px]"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(project.signed_document_hash!);
                          toast.success("Document hash copied.");
                        } catch {
                          toast.error("Could not copy hash.");
                        }
                      }}
                    >
                      <Copy className="size-3" />
                      Copy
                    </Button>
                  )}
                </div>
                <p className="mt-1 font-mono text-[11px] break-all text-zinc-800">
                  {project.signed_document_hash || "Recorded prior to hash indexing"}
                </p>
              </div>

              {signatureEvents.length > 0 && (
                <div className="space-y-2">
                  <p className="font-medium text-zinc-500">Recorded Audit Event IDs</p>
                  <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200/80">
                    {signatureEvents.map((ev) => (
                      <li
                        key={ev.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                      >
                        <div className="space-y-0.5">
                          <span className="font-medium text-zinc-900">
                            {ev.event_type === "approved"
                              ? "Proposal signed"
                              : ev.event_type === "change_approved"
                                ? "Change order approved"
                                : "Change order declined"}
                            {ev.actor_name ? ` — ${ev.actor_name}` : ""}
                          </span>
                          <p className="font-mono text-[11px] text-zinc-500">Event ID: {ev.id}</p>
                        </div>
                        <span className="tabular text-[11px] text-zinc-500">
                          {formatUtcTimestamp(ev.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
