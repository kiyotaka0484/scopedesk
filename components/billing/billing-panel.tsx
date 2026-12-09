"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CreditCard,
  Info,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { toggleDemoPlanAction } from "@/app/dashboard/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import {
  FREE_MAX_ACTIVE_PROJECTS,
  FREE_MAX_CHANGE_ORDERS_PER_PROJECT,
  FREE_PLAN_FEATURES,
  PRO_ANNUAL_MONTHLY_PRICE_USD,
  PRO_MONTHLY_PRICE_USD,
  PRO_PLAN_FEATURES,
  isProPlan,
} from "@/lib/plans";
import { cn } from "@/lib/utils";
import type { PlanTier, SubscriptionStatus } from "@/types/database";

export function BillingPanel({
  planTier,
  activeProjectCount,
  hasStripeCustomer,
  stripeConfigured,
  isDemo,
  subscriptionStatus,
  currentPeriodEnd,
  checkoutStatus,
  selectedPlan,
  initialAnnual = false,
}: {
  planTier: PlanTier;
  activeProjectCount: number;
  hasStripeCustomer: boolean;
  stripeConfigured: boolean;
  isDemo: boolean;
  subscriptionStatus?: SubscriptionStatus | null;
  currentPeriodEnd?: string | null;
  checkoutStatus?: "success" | "cancelled";
  selectedPlan?: "pro";
  initialAnnual?: boolean;
}) {
  const router = useRouter();
  const [annual, setAnnual] = useState(initialAnnual);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [isSimulating, startSimulateTransition] = useTransition();

  const isPro = isProPlan(planTier);
  const canSimulateDemoPlan = !stripeConfigured && isDemo;
  const proDisplayPrice = annual ? PRO_ANNUAL_MONTHLY_PRICE_USD : PRO_MONTHLY_PRICE_USD;
  const usagePercent = isPro
    ? 100
    : Math.min(100, Math.round((activeProjectCount / FREE_MAX_ACTIVE_PROJECTS) * 100));

  async function handleStripeCheckout() {
    setCheckoutLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingCycle: annual ? "annual" : "monthly" }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        url?: string;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.url) {
        toast.error(json.error ?? "Could not start Stripe checkout.");
        return;
      }

      window.location.href = json.url;
    } catch {
      toast.error("Network error while connecting to Stripe.");
    } finally {
      setCheckoutLoading(false);
    }
  }

  function handleDemoSimulate(targetTier: PlanTier) {
    startSimulateTransition(async () => {
      const res = await toggleDemoPlanAction({ targetTier });
      if (!res.ok) {
        toast.error(res.error ?? "Could not update simulated plan.");
        return;
      }
      toast.success(
        targetTier === "pro"
          ? "Demo workspace switched to Pro."
          : "Demo workspace switched back to Free.",
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {selectedPlan === "pro" && !isPro && (
        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-sm text-indigo-950">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">ScopeDesk Pro preselected</p>
            <p className="text-xs text-indigo-900">
              {stripeConfigured
                ? "Complete your Pro upgrade below to unlock unlimited active proposals, unlimited change orders, and custom portal branding."
                : canSimulateDemoPlan
                  ? "Use the Demo only simulation button below to preview Pro features inside this sandbox."
                  : "Self-serve billing is currently turned off on this deployment. Contact your workspace administrator to enable Pro."}
            </p>
          </div>
        </div>
      )}

      {checkoutStatus === "success" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          <div>
            <p className="font-medium">Subscription checkout completed</p>
            <p className="text-xs text-emerald-800">
              Your workspace is synced with Stripe. If your plan still shows Free, wait a moment
              for the webhook to arrive and refresh.
            </p>
          </div>
        </div>
      )}

      {checkoutStatus === "cancelled" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-700">
          <Info className="mt-0.5 size-4 shrink-0 text-zinc-500" />
          <span>Checkout was cancelled. Your current plan has not changed.</span>
        </div>
      )}

      {subscriptionStatus === "past_due" && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Payment past due — Pro grace period active</p>
              <p className="text-xs text-amber-900">
                Your latest subscription invoice failed. Your Pro features remain active during the
                grace period; please update your payment method in Stripe to avoid downgrade.
              </p>
            </div>
          </div>
          {stripeConfigured && hasStripeCustomer && (
            <Button
              type="button"
              size="sm"
              disabled={checkoutLoading}
              onClick={handleStripeCheckout}
              className="shrink-0"
            >
              {checkoutLoading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CreditCard className="size-3.5" />
              )}
              Update payment method
            </Button>
          )}
        </div>
      )}

      {/* Current Plan & Usage Summary */}
      <Card className="border-zinc-200/90 bg-white shadow-2xs">
        <CardHeader className="border-b border-zinc-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                Current Workspace Plan
                <Badge
                  variant="outline"
                  className={
                    isPro
                      ? "border-indigo-200 bg-indigo-50 text-indigo-700 uppercase"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 uppercase"
                  }
                >
                  {planTier}
                </Badge>
                {subscriptionStatus === "past_due" && (
                  <Badge
                    variant="outline"
                    className="border-amber-300 bg-amber-50 text-amber-800 uppercase"
                  >
                    Past due
                  </Badge>
                )}
              </CardTitle>
              <CardDescription className="mt-0.5">
                {isPro
                  ? "Unlimited active projects, custom portal branding, and unlimited change orders."
                  : `Free tier includes up to ${FREE_MAX_ACTIVE_PROJECTS} active projects and ${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} non-declined change order per project (clients can always request more; Pro unlocks quoting beyond 1).`}
                {currentPeriodEnd && (
                  <span className="mt-1 block text-xs text-zinc-500">
                    Current billing period ends {formatDateTime(currentPeriodEnd)}.
                  </span>
                )}
              </CardDescription>
            </div>

            {stripeConfigured && isPro && hasStripeCustomer && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={checkoutLoading}
                onClick={handleStripeCheckout}
              >
                {checkoutLoading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <CreditCard className="size-3.5" />
                )}
                Manage Subscription
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="grid gap-4 pt-5 sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
              <span>Active projects</span>
              <span className="tabular font-semibold text-zinc-900">
                {isPro
                  ? `${activeProjectCount} / Unlimited`
                  : `${activeProjectCount} / ${FREE_MAX_ACTIVE_PROJECTS}`}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  !isPro && activeProjectCount >= FREE_MAX_ACTIVE_PROJECTS
                    ? "bg-amber-500"
                    : "bg-primary",
                )}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-3.5">
            <p className="text-xs font-medium text-zinc-500">Change orders per project</p>
            <p className="mt-1.5 text-sm font-semibold text-zinc-950">
              {isPro
                ? "Unlimited"
                : `${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} non-declined per project`}
            </p>
          </div>

          <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-3.5">
            <p className="text-xs font-medium text-zinc-500">Custom portal branding</p>
            <p className="mt-1.5 text-sm font-semibold text-zinc-950">
              {isPro ? "Unlocked" : "Pro only (Default Indigo)"}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Billing disabled notice for non-demo workspaces */}
      {!stripeConfigured && !isDemo && (
        <Card className="border-zinc-200/90 bg-zinc-50/70 shadow-2xs">
          <CardContent className="flex items-start gap-3 p-5">
            <Info className="mt-0.5 size-4 shrink-0 text-zinc-500" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-zinc-950">
                Billing is not enabled on this deployment
              </p>
              <p className="max-w-2xl text-xs leading-relaxed text-zinc-600">
                Self-serve subscription upgrades are currently turned off for this workspace.
                Contact your workspace administrator if you need a plan adjustment.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Demo Upgrade Simulation (demo sandbox only when Stripe is disabled) */}
      {canSimulateDemoPlan && (
        <Card className="border-amber-200/80 bg-amber-50/40 shadow-2xs">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-amber-700" />
                <p className="text-sm font-semibold text-zinc-950">Simulate Pro upgrade</p>
                <Badge
                  variant="outline"
                  className="border-amber-300 bg-white text-[10px] font-medium text-amber-800"
                >
                  Demo only
                </Badge>
              </div>
              <p className="max-w-2xl text-xs leading-relaxed text-zinc-600">
                Toggle between Free and Pro inside this temporary demo sandbox to test unlimited
                projects, custom portal branding, and unlimited change orders.
              </p>
            </div>

            <Button
              type="button"
              variant={isPro ? "outline" : "default"}
              size="sm"
              disabled={isSimulating}
              onClick={() => handleDemoSimulate(isPro ? "free" : "pro")}
              className="shrink-0"
            >
              {isSimulating ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Updating plan…
                </>
              ) : isPro ? (
                "Switch Back to Free"
              ) : (
                "Simulate Pro upgrade"
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Plan Comparison */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-zinc-900">Available Plans</h2>

          <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                !annual ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-950",
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                annual ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-950",
              )}
            >
              Annual
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                  annual
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-emerald-50 text-emerald-700",
                )}
              >
                Save 20%
              </span>
            </button>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Free */}
          <Card className="flex flex-col justify-between border-zinc-200/90 bg-white shadow-2xs">
            <div>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg font-semibold text-zinc-950">Free</CardTitle>
                  {!isPro && (
                    <Badge
                      variant="outline"
                      className="border-zinc-300 bg-zinc-100 text-[11px] font-medium text-zinc-700"
                    >
                      Current plan
                    </Badge>
                  )}
                </div>
                <CardDescription>
                  Ideal for solo freelancers validating their first scoped proposals.
                </CardDescription>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="tabular text-3xl font-semibold text-zinc-950">$0</span>
                  <span className="text-sm text-zinc-500">/ month</span>
                </div>
              </CardHeader>

              <CardContent className="pt-2">
                <ul className="space-y-2.5 text-sm text-zinc-700">
                  {FREE_PLAN_FEATURES.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </div>

            <CardFooter className="border-t border-zinc-100 bg-white pt-4">
              {!isPro ? (
                <Button type="button" variant="outline" className="w-full" disabled>
                  Active on Free
                </Button>
              ) : canSimulateDemoPlan ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={isSimulating}
                  onClick={() => handleDemoSimulate("free")}
                >
                  {isSimulating ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Updating…
                    </>
                  ) : (
                    "Switch to Free (Demo only)"
                  )}
                </Button>
              ) : stripeConfigured ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={checkoutLoading}
                  onClick={handleStripeCheckout}
                >
                  Manage in Stripe Portal
                </Button>
              ) : (
                <Button type="button" variant="outline" className="w-full" disabled>
                  Managed by administrator
                </Button>
              )}
            </CardFooter>
          </Card>

          {/* Pro */}
          <Card
            className={cn(
              "flex flex-col justify-between border-primary/40 bg-white shadow-2xs ring-2",
              selectedPlan === "pro" && !isPro
                ? "border-primary ring-primary/25"
                : "ring-primary/10",
            )}
          >
            <div>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg font-semibold text-zinc-950">Pro</CardTitle>
                  <Badge
                    variant="outline"
                    className="border-indigo-200 bg-indigo-50 text-[11px] font-medium text-indigo-700"
                  >
                    {isPro
                      ? "Current plan"
                      : selectedPlan === "pro"
                        ? "Selected plan"
                        : "Recommended"}
                  </Badge>
                </div>
                <CardDescription>
                  Built for active freelancers and boutique agencies scaling client work.
                </CardDescription>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="tabular text-3xl font-semibold text-zinc-950">
                    ${proDisplayPrice}
                  </span>
                  <span className="text-sm text-zinc-500">
                    / month {annual && <span className="text-zinc-400">· billed annually</span>}
                  </span>
                </div>
              </CardHeader>

              <CardContent className="pt-2">
                <ul className="space-y-2.5 text-sm text-zinc-700">
                  {PRO_PLAN_FEATURES.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </div>

            <CardFooter className="border-t border-zinc-100 bg-white pt-4">
              {stripeConfigured ? (
                <Button
                  type="button"
                  className="w-full"
                  disabled={checkoutLoading}
                  onClick={handleStripeCheckout}
                >
                  {checkoutLoading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Opening Stripe...
                    </>
                  ) : isPro ? (
                    "Manage Pro Subscription"
                  ) : (
                    `Upgrade to Pro — $${proDisplayPrice}/mo`
                  )}
                </Button>
              ) : !canSimulateDemoPlan ? (
                <Button type="button" variant="outline" className="w-full" disabled>
                  {isPro ? "Active on Pro" : "Billing not enabled"}
                </Button>
              ) : isPro ? (
                <Button type="button" variant="outline" className="w-full" disabled>
                  Active on Pro (Demo only)
                </Button>
              ) : (
                <Button
                  type="button"
                  className="w-full"
                  disabled={isSimulating}
                  onClick={() => handleDemoSimulate("pro")}
                >
                  {isSimulating ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Upgrading…
                    </>
                  ) : (
                    "Simulate Pro upgrade (Demo only)"
                  )}
                </Button>
              )}
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
