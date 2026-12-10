// AUTH: Stripe HMAC webhook signature verified via stripe.webhooks.constructEvent + stripe_events idempotency
import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";

import { isStripeWebhookConfigured } from "@/lib/env";
import { createStripeClient } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlanTier, SubscriptionStatus } from "@/types/database";

function customerIdOf(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null,
): string | null {
  if (!customer) return null;
  return typeof customer === "string" ? customer : customer.id;
}

function extractPeriodEndIso(sub: Stripe.Subscription | null | undefined): string | null {
  if (!sub) return null;
  const itemEnd = sub.items?.data?.[0]?.current_period_end;
  const legacyEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
  const epochSeconds = itemEnd ?? legacyEnd;
  if (typeof epochSeconds !== "number" || !Number.isFinite(epochSeconds) || epochSeconds <= 0) {
    return null;
  }
  return new Date(epochSeconds * 1000).toISOString();
}

function mapStripeSubscription(sub: Stripe.Subscription): {
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  currentPeriodEnd: string | null;
} | null {
  const currentPeriodEnd = extractPeriodEndIso(sub);
  switch (sub.status) {
    case "active":
      return { planTier: "pro", subscriptionStatus: "active", currentPeriodEnd };
    case "trialing":
      return { planTier: "pro", subscriptionStatus: "trialing", currentPeriodEnd };
    case "past_due":
      // Grace state: keep Pro access while warning the user to update billing.
      return { planTier: "pro", subscriptionStatus: "past_due", currentPeriodEnd };
    case "unpaid":
      return { planTier: "free", subscriptionStatus: "unpaid", currentPeriodEnd };
    case "canceled":
      return { planTier: "free", subscriptionStatus: "canceled", currentPeriodEnd };
    default:
      // Transient statuses (e.g. incomplete, incomplete_expired, paused) do not alter active plan.
      return null;
  }
}

async function updatePlanForTarget(params: {
  userId: string | null | undefined;
  customerId: string | null;
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus | null;
  currentPeriodEnd?: string | null;
}) {
  // Service role needed: Stripe webhooks carry no user session and profiles.plan_tier / subscription_status
  // are excluded from authenticated UPDATE grants.
  const admin = createAdminClient();
  if (!admin) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");

  const basePayload: {
    plan_tier: PlanTier;
    subscription_status: SubscriptionStatus | null;
    current_period_end?: string | null;
    stripe_customer_id?: string;
  } = {
    plan_tier: params.planTier,
    subscription_status: params.subscriptionStatus,
  };

  if (params.currentPeriodEnd !== undefined) {
    basePayload.current_period_end = params.currentPeriodEnd;
  }

  if (params.userId) {
    if (params.customerId) basePayload.stripe_customer_id = params.customerId;
    // Service role needed: updates subscription state scoped to the single verified profile primary key (id).
    const { error } = await admin.from("profiles").update(basePayload).eq("id", params.userId);
    if (error) throw error;
    return;
  }

  if (params.customerId) {
    // Service role needed: updates subscription state scoped to the single UNIQUE stripe_customer_id row.
    const { error } = await admin
      .from("profiles")
      .update(basePayload)
      .eq("stripe_customer_id", params.customerId);
    if (error) throw error;
  }
}

export async function POST(request: NextRequest) {
  const stripe = createStripeClient();
  // Service role needed: stripe_events revokes all anon/authenticated access for webhook idempotency tracking.
  const admin = createAdminClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";

  if (!stripe || !isStripeWebhookConfigured() || !admin) {
    return NextResponse.json(
      { ok: false, error: "Stripe webhook handler is not configured." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { ok: false, error: "Missing stripe-signature header." },
      { status: 400 },
    );
  }

  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error("[stripe:webhook:verify]", err);
    return NextResponse.json(
      { ok: false, error: "Invalid Stripe signature." },
      { status: 400 },
    );
  }

  // Service role needed: insert-first idempotency guard keyed by unique Stripe event.id PK.
  const { error: idempotencyError } = await admin
    .from("stripe_events")
    .insert({ id: event.id, event_type: event.type });

  if (idempotencyError) {
    if (idempotencyError.code === "23505") {
      return NextResponse.json({ ok: true, received: true, duplicate: true });
    }
    console.error("[stripe:webhook:idempotency]", idempotencyError);
    return NextResponse.json(
      { ok: false, error: "Could not record Stripe webhook event." },
      { status: 500 },
    );
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === "subscription") {
          const userId = session.metadata?.user_id || session.client_reference_id;
          const customerId = customerIdOf(session.customer);
          const subId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription?.id;
          const sub = subId ? await stripe.subscriptions.retrieve(subId).catch(() => null) : null;
          const mapped = (sub ? mapStripeSubscription(sub) : null) ?? {
            planTier: "pro" as const,
            subscriptionStatus: "active" as const,
            currentPeriodEnd: null,
          };

          await updatePlanForTarget({
            userId,
            customerId,
            planTier: mapped.planTier,
            subscriptionStatus: mapped.subscriptionStatus,
            currentPeriodEnd: mapped.currentPeriodEnd,
          });
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = sub.metadata?.user_id;
        const customerId = customerIdOf(sub.customer);
        const mapped = mapStripeSubscription(sub);

        if (mapped) {
          await updatePlanForTarget({
            userId,
            customerId,
            planTier: mapped.planTier,
            subscriptionStatus: mapped.subscriptionStatus,
            currentPeriodEnd: mapped.currentPeriodEnd,
          });
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = customerIdOf(invoice.customer);
        if (customerId) {
          // Service role needed: sets past_due grace status scoped to the single UNIQUE stripe_customer_id row.
          const { error } = await admin
            .from("profiles")
            .update({ subscription_status: "past_due" })
            .eq("stripe_customer_id", customerId);
          if (error) throw error;
        }
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = sub.metadata?.user_id;
        const customerId = customerIdOf(sub.customer);

        await updatePlanForTarget({
          userId,
          customerId,
          planTier: "free",
          subscriptionStatus: "canceled",
          currentPeriodEnd: null,
        });
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ ok: true, received: true });
  } catch (err) {
    // Service role needed: roll back only this failed event.id PK so Stripe can retry delivery.
    await admin.from("stripe_events").delete().eq("id", event.id);
    console.error("[stripe:webhook:handle]", err);
    return NextResponse.json(
      { ok: false, error: "Webhook processing failed." },
      { status: 500 },
    );
  }
}
