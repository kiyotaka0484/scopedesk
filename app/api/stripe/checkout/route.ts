// AUTH: signed-in user via supabase.auth.getUser(); per-user+IP rate limit (10/m) + server-owned Stripe session
import { NextResponse, type NextRequest } from "next/server";

import { getAppUrl, isSupabaseConfigured } from "@/lib/env";
import { PRO_ANNUAL_TOTAL_CENTS, PRO_MONTHLY_PRICE_CENTS } from "@/lib/plans";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createStripeClient } from "@/lib/stripe/server";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, stripeCheckoutSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured on this server." },
      { status: 503 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  const limit = await rateLimit(
    `stripe-checkout:${user.id}:${clientIp(request.headers)}`,
    10,
    60_000,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many billing requests. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let rawBody: unknown = {};
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
    }
  }

  const parsed = stripeCheckoutSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid billing cycle.",
        fieldErrors: fieldErrorsFrom(parsed.error),
      },
      { status: 400 },
    );
  }

  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json(
      {
        ok: false,
        error: "Billing is not enabled on this deployment.",
      },
      { status: 503 },
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("stripe_customer_id, plan_tier")
    .eq("id", user.id)
    .maybeSingle();

  const appUrl = getAppUrl();

  try {
    if (profile?.plan_tier === "pro" && profile.stripe_customer_id) {
      const portalSession = await stripe.billingPortal.sessions.create({
        customer: profile.stripe_customer_id,
        return_url: `${appUrl}/dashboard/billing`,
      });
      return NextResponse.json({
        ok: true,
        url: portalSession.url,
        kind: "portal",
      });
    }

    const { billingCycle } = parsed.data;
    const isAnnual = billingCycle === "annual";
    const envPriceId = isAnnual
      ? process.env.STRIPE_PRO_ANNUAL_PRICE_ID?.trim()
      : process.env.STRIPE_PRO_PRICE_ID?.trim();

    const lineItem = envPriceId
      ? { price: envPriceId, quantity: 1 }
      : {
          price_data: {
            currency: "usd",
            product_data: {
              name: "ScopeDesk Pro",
              description:
                "Unlimited active projects, custom agency branding, and unlimited change orders",
            },
            recurring: {
              interval: (isAnnual ? "year" : "month") as "year" | "month",
            },
            unit_amount: isAnnual ? PRO_ANNUAL_TOTAL_CENTS : PRO_MONTHLY_PRICE_CENTS,
          },
          quantity: 1,
        };

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [lineItem],
      ...(profile?.stripe_customer_id
        ? { customer: profile.stripe_customer_id }
        : { customer_email: user.email ?? undefined }),
      client_reference_id: user.id,
      metadata: { user_id: user.id },
      subscription_data: {
        metadata: { user_id: user.id },
      },
      success_url: `${appUrl}/dashboard/billing?checkout=success`,
      cancel_url: `${appUrl}/dashboard/billing?checkout=cancelled`,
    });

    if (!session.url) {
      return NextResponse.json(
        { ok: false, error: "Stripe did not return a checkout URL." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      ok: true,
      url: session.url,
      kind: "checkout",
    });
  } catch (err) {
    console.error("[stripe:checkout]", err);
    return NextResponse.json(
      { ok: false, error: "Could not start Stripe billing session." },
      { status: 502 },
    );
  }
}
