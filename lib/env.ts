import { z } from "zod";

/**
 * Centralised, typed access to environment variables.
 *
 * Public values (NEXT_PUBLIC_*) must be referenced literally so Next.js can
 * inline them into the client bundle. Server-only secrets are never imported
 * into client components (see lib/supabase/admin.ts which uses "server-only").
 */

const SUPABASE_URL_PLACEHOLDERS = new Set(["", "https://your-project-id.supabase.co"]);
const SUPABASE_KEY_PLACEHOLDERS = new Set(["", "your-supabase-anon-key"]);

const productionEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL")
    .refine((v) => !SUPABASE_URL_PLACEHOLDERS.has(v), {
      message: "NEXT_PUBLIC_SUPABASE_URL cannot be left as a placeholder value in production",
    }),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .trim()
    .min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY is required")
    .refine((v) => !SUPABASE_KEY_PLACEHOLDERS.has(v), {
      message: "NEXT_PUBLIC_SUPABASE_ANON_KEY cannot be left as a placeholder value in production",
    }),
});

let productionValidated = false;

/**
 * Fails fast on production server startup when required Supabase variables are
 * missing or still placeholders. Skipped in the browser and during `next build`.
 */
export function validateProductionEnv() {
  if (productionValidated) return;
  if (typeof window !== "undefined") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const parsed = productionEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `- ${issue.message}`).join("\n");
    throw new Error(
      `ScopeDesk startup failed due to invalid production environment variables:\n${details}`,
    );
  }

  productionValidated = true;
}

validateProductionEnv();

export type SupabasePublicEnv = { url: string; anonKey: string };

export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (SUPABASE_URL_PLACEHOLDERS.has(url) || SUPABASE_KEY_PLACEHOLDERS.has(anonKey)) {
    return null;
  }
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

const CRON_SECRET_PLACEHOLDERS = new Set([
  "",
  "your-cron-secret",
  "your-cron-secret-at-least-32-chars",
  "replace-with-a-long-random-secret",
]);

/** Secret bearer token used by Vercel Cron to invoke /api/cron/cleanup-demo. */
export function getCronSecret(): string | null {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  return CRON_SECRET_PLACEHOLDERS.has(secret) ? null : secret;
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

const RESEND_KEY_PLACEHOLDERS = new Set(["", "re_your_resend_api_key"]);
const EMAIL_FROM_PLACEHOLDERS = new Set(["", "ScopeDesk <notifications@yourdomain.com>"]);

export function getResendConfig(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.EMAIL_FROM?.trim() ?? "";
  if (RESEND_KEY_PLACEHOLDERS.has(apiKey) || EMAIL_FROM_PLACEHOLDERS.has(from)) {
    return null;
  }
  return { apiKey, from };
}

/** Optional recipient for /contact submissions; falls back to the address in EMAIL_FROM. */
export function getContactRecipientEmail(): string | null {
  const explicit = process.env.CONTACT_EMAIL?.trim() ?? "";
  if (explicit && explicit !== "support@yourdomain.com") return explicit;

  const resend = getResendConfig();
  if (!resend) return null;
  const angleMatch = resend.from.match(/<([^>]+)>/);
  return (angleMatch?.[1] ?? resend.from).trim() || null;
}

export function getAuditSalt(): string {
  const salt = process.env.AUDIT_SALT?.trim();
  if (salt && salt !== "replace-with-random-audit-salt") return salt;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceRole) return serviceRole.slice(0, 32);
  return "scopedesk-dev-audit-salt";
}

const UPSTASH_URL_PLACEHOLDERS = new Set(["", "https://your-redis.upstash.io"]);
const UPSTASH_TOKEN_PLACEHOLDERS = new Set(["", "your-upstash-redis-rest-token"]);

export function getUpstashRedisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "") ?? "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? "";
  if (UPSTASH_URL_PLACEHOLDERS.has(url) || UPSTASH_TOKEN_PLACEHOLDERS.has(token)) {
    return null;
  }
  return { url, token };
}
