"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FREE_PLAN_FEATURES,
  PRO_ANNUAL_MONTHLY_PRICE_USD,
  PRO_MONTHLY_PRICE_USD,
  PRO_PLAN_FEATURES,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

export function PricingSection({ signedIn = false }: { signedIn?: boolean }) {
  const [annual, setAnnual] = useState(true);
  const proPrice = annual ? PRO_ANNUAL_MONTHLY_PRICE_USD : PRO_MONTHLY_PRICE_USD;
  const cycleParam = annual ? "annual" : "monthly";
  const proHref = signedIn
    ? `/dashboard/billing?plan=pro&cycle=${cycleParam}`
    : `/signup?plan=pro&cycle=${cycleParam}`;

  return (
    <section id="pricing" className="border-t border-zinc-200/80 bg-zinc-50/60 py-20 sm:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            Transparent pricing
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Pays for itself on your first protected change order.
          </h2>
          <p className="mt-3 text-base text-zinc-600">
            Start free with zero time limits. Upgrade when your client pipeline grows.
          </p>

          {/* Billing cadence toggle */}
          <div className="mt-7 inline-flex items-center rounded-lg border border-zinc-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                !annual ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-950",
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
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

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {/* Free Tier */}
          <Card className="flex flex-col justify-between border-zinc-200 bg-white shadow-xs">
            <div>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-zinc-950">Free</CardTitle>
                <CardDescription>
                  For solo freelancers testing structured scope locks.
                </CardDescription>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="tabular text-4xl font-semibold tracking-tight text-zinc-950">
                    $0
                  </span>
                  <span className="text-sm text-zinc-500">/ month</span>
                </div>
              </CardHeader>

              <CardContent className="pt-2">
                <ul className="space-y-3 text-sm text-zinc-700">
                  {FREE_PLAN_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </div>

            <CardFooter className="border-t border-zinc-100 bg-white pt-5">
              <Link
                href={signedIn ? "/dashboard" : "/signup"}
                className={cn(buttonVariants({ variant: "outline" }), "h-9 w-full font-medium")}
              >
                {signedIn ? "Go to Dashboard" : "Start free"}
              </Link>
            </CardFooter>
          </Card>

          {/* Pro Tier */}
          <Card className="flex flex-col justify-between border-primary/50 bg-white shadow-xs ring-2 ring-primary/10">
            <div>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg font-semibold text-zinc-950">Pro</CardTitle>
                  <Badge
                    variant="outline"
                    className="border-indigo-200 bg-indigo-50 text-[11px] font-medium text-indigo-700"
                  >
                    Most popular
                  </Badge>
                </div>
                <CardDescription>
                  For busy freelancers and boutique agencies managing active retainers.
                </CardDescription>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="tabular text-4xl font-semibold tracking-tight text-zinc-950">
                    ${proPrice}
                  </span>
                  <span className="text-sm text-zinc-500">
                    / month {annual && <span className="text-zinc-400">· billed annually</span>}
                  </span>
                </div>
              </CardHeader>

              <CardContent className="pt-2">
                <ul className="space-y-3 text-sm text-zinc-700">
                  {PRO_PLAN_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </div>

            <CardFooter className="flex flex-col gap-2 border-t border-zinc-100 bg-white pt-5">
              <Link
                href={proHref}
                className={cn(buttonVariants({ variant: "default" }), "h-9 w-full font-medium")}
              >
                {signedIn ? (
                  <>
                    Go to Pro Billing
                    <ArrowRight className="size-3.5" />
                  </>
                ) : (
                  "Get started with Pro"
                )}
              </Link>
              {!signedIn && (
                <Link
                  href="/login?demo=1"
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    "w-full text-xs text-zinc-600",
                  )}
                >
                  Or try the one-click interactive demo
                </Link>
              )}
            </CardFooter>
          </Card>
        </div>
      </div>
    </section>
  );
}
