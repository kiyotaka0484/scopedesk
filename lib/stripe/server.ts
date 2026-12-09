import "server-only";

import Stripe from "stripe";

import { isStripeConfigured } from "@/lib/env";

/**
 * Server-only Stripe SDK instance.
 * Returns null when STRIPE_SECRET_KEY is missing or left as a placeholder.
 */
export function createStripeClient(): Stripe | null {
  if (!isStripeConfigured()) return null;
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return new Stripe(secretKey);
}
