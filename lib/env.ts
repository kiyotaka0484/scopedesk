/**
 * Centralised, typed access to environment variables.
 *
 * Public values (NEXT_PUBLIC_*) must be referenced literally so Next.js can
 * inline them into the client bundle. Server-only secrets are never imported
 * into client components (see lib/supabase/admin.ts which uses "server-only").
 */

export type SupabasePublicEnv = { url: string; anonKey: string };

export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function requireSupabasePublicEnv(): SupabasePublicEnv {
  const env = getSupabasePublicEnv();
  if (!env) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see .env.example).",
    );
  }
  return env;
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicEnv() !== null;
}

/** Absolute base URL used for auth redirects and shareable client links. */
export function getAppUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}

/** Demo login is on by default; set ENABLE_DEMO_LOGIN=false to disable it. */
export function isDemoEnabled(): boolean {
  return process.env.ENABLE_DEMO_LOGIN !== "false";
}

export function getDemoEmail(): string {
  return (process.env.DEMO_USER_EMAIL ?? "demo@scopedesk.app").trim().toLowerCase();
}

const STRIPE_KEY_PLACEHOLDERS = new Set(["", "sk_test_your_stripe_secret_key", "sk_live_your_stripe_secret_key"]);
const STRIPE_WEBHOOK_PLACEHOLDERS = new Set(["", "whsec_your_stripe_webhook_secret"]);

export function isStripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  return !STRIPE_KEY_PLACEHOLDERS.has(key);
}

export function isStripeWebhookConfigured(): boolean {
  if (!isStripeConfigured()) return false;
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  return !STRIPE_WEBHOOK_PLACEHOLDERS.has(secret);
}
