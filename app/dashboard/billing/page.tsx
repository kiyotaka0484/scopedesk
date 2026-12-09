import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BillingPanel } from "@/components/billing/billing-panel";
import { isStripeConfigured, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Billing & Plan",
};

type SearchParams = Promise<{
  checkout?: string | string[];
}>;

async function BillingContent({ searchParams }: { searchParams: SearchParams }) {
  if (!isSupabaseConfigured()) redirect("/login");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const params = await searchParams;
  const rawCheckout = Array.isArray(params.checkout) ? params.checkout[0] : params.checkout;
  const checkoutStatus =
    rawCheckout === "success" || rawCheckout === "cancelled" ? rawCheckout : undefined;

  const [{ data: profile }, { count: activeProjectCount }] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan_tier, stripe_customer_id, subscription_status, current_period_end, is_demo")
      .eq("id", user.id)
      .maybeSingle(),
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
      />
    </div>
  );
}

function BillingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-7 w-52 animate-pulse rounded bg-zinc-200/70" />
        <div className="h-4 w-80 animate-pulse rounded bg-zinc-100" />
      </div>
      <div className="h-44 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        <div className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      </div>
    </div>
  );
}

export default function BillingPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<BillingSkeleton />}>
      <BillingContent searchParams={searchParams} />
    </Suspense>
  );
}
