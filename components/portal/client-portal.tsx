"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock, Printer } from "lucide-react";
import { toast } from "sonner";

import { PortalApprovalCard } from "@/components/portal/portal-approval-card";
import { PortalChangeOrdersCard } from "@/components/portal/portal-change-orders-card";
import {
  PortalMilestonesCard,
  PortalScopeGrid,
} from "@/components/portal/portal-scope-sections";
import { SignatureCertificateCard } from "@/components/portal/signature-certificate-card";
import { ProjectStatusBadge } from "@/components/project/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDateTime, pluralize } from "@/lib/format";
import {
  applyChangeOrderDecision,
  applyProposalApproval,
  extractPortalApiError,
  prependClientChangeRequest,
  type ProposalApprovalData,
} from "@/lib/portal-state";
import { approvedExtraDays, contractTotal, deliverableProgress } from "@/lib/projects";
import type { ApiResult, PortalSignatureEvent, PublicProject } from "@/types/portal";

export function ClientPortal({ initialData }: { initialData: PublicProject }) {
  const router = useRouter();
  const [data, setData] = useState<PublicProject>(initialData);
  const [signing, setSigning] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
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

  async function handleApproveProposal(signerName: string) {
    setSigning(true);
    try {
      const res = await fetch(`/api/portal/${project.public_slug}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signerName, agreed: true }),
      });
      const json = (await res.json()) as ApiResult<ProposalApprovalData>;

      if (!res.ok || !json.ok || !json.data) {
        toast.error(extractPortalApiError(json, "Unable to sign proposal."));
        return;
      }

      const approval = json.data;
      setData((prev) => applyProposalApproval(prev, approval, json.signatureEvent));
      router.refresh();
      toast.success("Proposal signed and scope locked.");
    } catch {
      toast.error("Network error while recording signature.");
    } finally {
      setSigning(false);
    }
  }

  async function handleChangeOrderDecision(
    orderId: string,
    decision: "approved" | "rejected",
    signerName: string,
  ) {
    setDecidingId(orderId);
    try {
      const res = await fetch(
        `/api/portal/${project.public_slug}/change-orders/${orderId}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, signerName }),
        },
      );
      const json = (await res.json()) as ApiResult<PublicProject["change_orders"][number]>;

      if (!res.ok || !json.ok || !json.data) {
        toast.error(extractPortalApiError(json, "Could not record decision."));
        return;
      }

      const updatedOrder = json.data;
      setData((prev) =>
        applyChangeOrderDecision(prev, orderId, updatedOrder, json.milestone, json.signatureEvent),
      );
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

  async function handleSubmitChangeRequest(payload: {
    requesterName: string;
    title: string;
    description: string;
  }): Promise<boolean> {
    setSubmittingRequest(true);
    try {
      const res = await fetch(`/api/portal/${project.public_slug}/change-orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as ApiResult<PublicProject["change_orders"][number]>;

      if (!res.ok || !json.ok || !json.data) {
        toast.error(extractPortalApiError(json, "Could not submit change request."));
        return false;
      }

      const createdOrder = json.data;
      setData((prev) => prependClientChangeRequest(prev, createdOrder));
      router.refresh();
      toast.success("Change request sent to the agency for quoting.");
      return true;
    } catch {
      toast.error("Network error while submitting change request.");
      return false;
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
          <span>ScopeDesk Scope &amp; Approval Record · Ref: {project.public_slug}</span>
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

        <PortalScopeGrid deliverables={deliverables} outOfScope={outOfScope} progress={progress} />

        <PortalMilestonesCard milestones={milestones} currency={project.currency} />

        {project.status === "sent" && (
          <PortalApprovalCard
            baseAmount={Number(project.total_amount)}
            currency={project.currency}
            signing={signing}
            onApprove={handleApproveProposal}
          />
        )}

        <PortalChangeOrdersCard
          projectStatus={project.status}
          currency={project.currency}
          defaultRequesterName={project.approved_by_name ?? ""}
          changeOrders={change_orders}
          decidingId={decidingId}
          submittingRequest={submittingRequest}
          onDecision={handleChangeOrderDecision}
          onSubmitRequest={handleSubmitChangeRequest}
        />

        {project.locked_at && project.approved_by_name && (
          <SignatureCertificateCard
            approvedByName={project.approved_by_name}
            approvedAt={project.approved_at}
            signedDocumentHash={project.signed_document_hash}
            signatureEvents={signatureEvents}
          />
        )}
      </main>
    </div>
  );
}
