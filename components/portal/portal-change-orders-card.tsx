"use client";

import { useState } from "react";
import { FilePlus2, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { ChangeOrderStatusBadge } from "@/components/project/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDateTime, pluralize } from "@/lib/format";
import type { ProjectStatus } from "@/types/database";
import type { PublicProject } from "@/types/portal";

export function PortalChangeOrdersCard({
  projectStatus,
  currency,
  defaultRequesterName,
  changeOrders,
  decidingId,
  submittingRequest,
  onDecision,
  onSubmitRequest,
}: {
  projectStatus: ProjectStatus;
  currency: string;
  defaultRequesterName: string;
  changeOrders: PublicProject["change_orders"];
  decidingId: string | null;
  submittingRequest: boolean;
  onDecision: (
    orderId: string,
    decision: "approved" | "rejected",
    signerName: string,
  ) => Promise<void>;
  onSubmitRequest: (payload: {
    requesterName: string;
    title: string;
    description: string;
  }) => Promise<boolean>;
}) {
  // Change order decision state (per pending agency CO — intentionally empty by default)
  const [coSignerNames, setCoSignerNames] = useState<Record<string, string>>({});

  // Client change request form state
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqName, setReqName] = useState<string | null>(null);
  const [reqTitle, setReqTitle] = useState("");
  const [reqDescription, setReqDescription] = useState("");

  const effectiveReqName = reqName ?? defaultRequesterName;

  async function handleDecide(orderId: string, decision: "approved" | "rejected") {
    const name = (coSignerNames[orderId] ?? "").trim();
    if (name.length < 2) {
      toast.error("Type your full name before approving or declining this change order.");
      return;
    }
    await onDecision(orderId, decision, name);
  }

  async function handleRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await onSubmitRequest({
      requesterName: effectiveReqName,
      title: reqTitle,
      description: reqDescription,
    });
    if (ok) {
      setReqTitle("");
      setReqDescription("");
      setShowRequestForm(false);
    }
  }

  return (
    <Card className="print-avoid-break border-zinc-200/90 bg-white shadow-xs print:shadow-none">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold text-zinc-950">Change Orders</CardTitle>
            <CardDescription>
              Additions or revisions requested outside the locked scope.
            </CardDescription>
          </div>

          {projectStatus === "approved" && (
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
        {showRequestForm && projectStatus === "approved" && (
          <form
            onSubmit={handleRequestSubmit}
            className="no-print space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4"
          >
            <p className="text-sm font-medium text-zinc-900">Request an out-of-scope addition</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="req-name" className="text-xs">
                  Your name
                </Label>
                <Input
                  id="req-name"
                  value={effectiveReqName}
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

        {changeOrders.length === 0 ? (
          <p className="py-2 text-sm text-zinc-500">
            No change orders yet. Everything stays within the original scope.
          </p>
        ) : (
          <div className="space-y-3">
            {changeOrders.map((co) => {
              const awaitingClientDecision =
                projectStatus === "approved" &&
                co.status === "pending" &&
                co.requested_by === "agency";
              const awaitingAgencyQuote =
                co.status === "pending" && co.requested_by === "client";
              const typedName = (coSignerNames[co.id] ?? "").trim();

              return (
                <div key={co.id} className="rounded-xl border border-zinc-200 bg-white p-4">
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
                        <p className="text-xs leading-relaxed text-zinc-600">{co.description}</p>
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
                          : `+${formatCurrency(co.added_amount, currency)}`}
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
                          disabled={decidingId === co.id || typedName.length < 2}
                          title={
                            typedName.length < 2
                              ? "Type your full name first to approve"
                              : undefined
                          }
                          onClick={() => handleDecide(co.id, "approved")}
                        >
                          {decidingId === co.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="size-3.5" />
                          )}
                          Approve (+{formatCurrency(co.added_amount, currency)})
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={decidingId === co.id || typedName.length < 2}
                          title={
                            typedName.length < 2
                              ? "Type your full name first to decline"
                              : undefined
                          }
                          onClick={() => handleDecide(co.id, "rejected")}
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
  );
}
