import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import BillingLoading from "@/app/dashboard/billing/loading";
import { BillingPanel } from "@/components/billing/billing-panel";
import { isStripeConfigured, isSupabaseConfigured } from "@/lib/env";
import { createClient, getCurrentProfile, getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Billing and Plan",
};

type SearchParams = Promise<{
  checkout?: string | string[];
  plan?: string | string[];
  cycle?: string | string[];
}>;

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function BillingContent({ searchParams }: { searchParams: SearchParams }) {
  if (!isSupabaseConfigured()) redirect("/login");

  const [user, supabase, params] = await Promise.all([
    getCurrentUser(),
    createClient(),
    searchParams,
  ]);
  if (!user) redirect("/login");

  const rawCheckout = firstParam(params.checkout);
  const rawPlan = firstParam(params.plan);
  const rawCycle = firstParam(params.cycle);
  const checkoutStatus =
    rawCheckout === "success" || rawCheckout === "cancelled" ? rawCheckout : undefined;
  const selectedPlan = rawPlan === "pro" ? "pro" : undefined;
  const initialAnnual = rawCycle === "annual";

  const [profile, { count: activeProjectCount }] = await Promise.all([
    getCurrentProfile(),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .neq("status", "completed"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
          Billing &amp; Subscription
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Monitor your active proposal allowance and manage your ScopeDesk Pro subscription.
        </p>
      </div>

      <BillingPanel
        planTier={profile?.plan_tier ?? "free"}
        activeProjectCount={activeProjectCount ?? 0}
        hasStripeCustomer={Boolean(profile?.stripe_customer_id)}
        stripeConfigured={isStripeConfigured()}
        isDemo={Boolean(profile?.is_demo)}
        subscriptionStatus={profile?.subscription_status ?? null}
        currentPeriodEnd={profile?.current_period_end ?? null}
        checkoutStatus={checkoutStatus}
        selectedPlan={selectedPlan}
        initialAnnual={initialAnnual}
      />
    </div>
  );
}

export default function BillingPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<BillingLoading />}>
      <BillingContent searchParams={searchParams} />
    </Suspense>
  );
}
