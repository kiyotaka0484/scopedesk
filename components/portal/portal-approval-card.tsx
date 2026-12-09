"use client";

import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format";

export function PortalApprovalCard({
  baseAmount,
  currency,
  signing,
  onApprove,
}: {
  baseAmount: number;
  currency: string;
  signing: boolean;
  onApprove: (signerName: string) => Promise<void>;
}) {
  const [signerName, setSignerName] = useState("");
  const [agreed, setAgreed] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!agreed) {
      toast.error("Please confirm you accept the included and out-of-scope items.");
      return;
    }
    await onApprove(signerName);
  }

  const canSign = agreed && signerName.trim().length >= 2;

  return (
    <Card className="no-print border-primary/30 bg-white shadow-xs ring-2 ring-primary/10">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
          <Lock className="size-4 text-primary" />
          Approve &amp; Lock Proposal Scope
        </CardTitle>
        <CardDescription>
          Signing confirms the deliverables, exclusions, and payment schedule above. Once locked,
          additions are handled as transparent change orders.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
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
                {formatCurrency(baseAmount, currency)}
              </span>{" "}
              base fee, and authorize work to begin.
            </span>
          </label>

          <span
            title={
              !canSign
                ? "Type your full name and check the agreement box above to sign"
                : undefined
            }
            className={!canSign ? "inline-flex cursor-not-allowed" : "inline-flex"}
          >
            <Button
              type="submit"
              disabled={signing || !canSign}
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
  );
}
