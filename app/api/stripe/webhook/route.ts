import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";

import { isStripeWebhookConfigured } from "@/lib/env";
import { createStripeClient } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlanTier } from "@/types/database";

function customerIdOf(customer: string | Stripe.Customer | Stripe.DeletedCustomer | null): string | null {
  if (!customer) return null;
  return typeof customer === "string" ? customer : customer.id;
}

async function updatePlanForTarget(
  userId: string | null | undefined,
  customerId: string | null,
  planTier: PlanTier,
) {
  const admin = createAdminClient();
  if (!admin) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");

  const payload = customerId
    ? { plan_tier: planTier, stripe_customer_id: customerId }
    : { plan_tier: planTier };

  if (userId) {
    const { error } = await admin.from("profiles").update(payload).eq("id", userId);
    if (error) throw error;
    return;
  }

  if (customerId) {
    const { error } = await admin
      .from("profiles")
      .update({ plan_tier: planTier })
      .eq("stripe_customer_id", customerId);
    if (error) throw error;
  }
}

export async function POST(request: NextRequest) {
  const stripe = createStripeClient();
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
    return NextResponse.json({ ok: false, error: "Missing stripe-signature header." }, { status: 400 });
  }

  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error("[stripe:webhook:verify]", err);
    return NextResponse.json({ ok: false, error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === "subscription") {
          const userId = session.metadata?.user_id || session.client_reference_id;
          const customerId = customerIdOf(session.customer);
          await updatePlanForTarget(userId, customerId, "pro");
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = sub.metadata?.user_id;
        const customerId = customerIdOf(sub.customer);
        const tier: PlanTier =
          sub.status === "active" || sub.status === "trialing" ? "pro" : "free";
        await updatePlanForTarget(userId, customerId, tier);
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = sub.metadata?.user_id;
        const customerId = customerIdOf(sub.customer);
        await updatePlanForTarget(userId, customerId, "free");
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[stripe:webhook:handle]", err);
    return NextResponse.json(
      { ok: false, error: "Webhook processing failed." },
      { status: 500 },
    );
  }
}
