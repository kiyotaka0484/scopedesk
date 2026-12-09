export type CspOptions = {
  isDev: boolean;
  isHttps: boolean;
  supabaseUrl?: string | null;
};

function supabaseConnectOrigins(supabaseUrl?: string | null): string[] {
  const raw = supabaseUrl?.trim();
  if (!raw) return [];
  try {
    const parsed = new URL(raw);
    const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    return [parsed.origin, `${wsProtocol}//${parsed.host}`];
  } catch {
    return [];
  }
}

/**
 * Builds the Content-Security-Policy header for ScopeDesk.
 *
 * Next.js 16 Cache Components (PPR) renders static shells at build time, which
 * is incompatible with per-request script nonces. In production we omit
 * `'unsafe-eval'` completely while keeping framework hydration, Tailwind/shadcn
 * inline styles, Supabase Auth/Realtime, Stripe Checkout/Billing, and
 * self-hosted Geist fonts working. `upgrade-insecure-requests` is added only on
 * HTTPS requests so local `next start` over HTTP works cleanly.
 */
export function buildCspHeader(opts: CspOptions): string {
  const extraSupabase = supabaseConnectOrigins(opts.supabaseUrl);
  const connectSources = Array.from(
    new Set([
      "'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      "https://api.stripe.com",
      "https://checkout.stripe.com",
      ...extraSupabase,
    ]),
  ).join(" ");

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${opts.isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSources}`,
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    ...(opts.isHttps ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}
