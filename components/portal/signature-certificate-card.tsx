"use client";

import { Copy, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUtcTimestamp } from "@/lib/format";
import { formatSignatureEventLabel } from "@/lib/portal-state";
import type { PortalSignatureEvent } from "@/types/portal";

export function SignatureCertificateCard({
  approvedByName,
  approvedAt,
  signedDocumentHash,
  signatureEvents,
}: {
  approvedByName: string;
  approvedAt: string | null;
  signedDocumentHash: string | null;
  signatureEvents: PortalSignatureEvent[];
}) {
  return (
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
          {signedDocumentHash ? (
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
            <p className="mt-0.5 text-sm font-semibold text-zinc-950">{approvedByName}</p>
          </div>
          <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3">
            <p className="font-medium text-zinc-500">Signed timestamp (UTC)</p>
            <p className="tabular mt-0.5 text-sm font-semibold text-zinc-950">
              {formatUtcTimestamp(approvedAt)}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium text-zinc-500">Canonical Scope Document Hash (SHA-256)</p>
            {signedDocumentHash && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="no-print h-6 text-[11px]"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(signedDocumentHash);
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
            {signedDocumentHash || "Recorded prior to hash indexing"}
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
                      {formatSignatureEventLabel(ev)}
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
  );
}
