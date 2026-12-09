import type { NextRequest } from "next/server";

import { buildCspHeader } from "@/lib/security/csp";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next.js 16 Proxy (formerly `middleware.ts`).
 * Refreshes Supabase auth cookies, guards /dashboard routes, and applies the
 * runtime Content-Security-Policy header.
 */
export async function proxy(request: NextRequest) {
  const response = await updateSession(request);

  const isDev = process.env.NODE_ENV === "development";
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isHttps = request.nextUrl.protocol === "https:" || forwardedProto === "https";

  response.headers.set(
    "Content-Security-Policy",
    buildCspHeader({
      isDev,
      isHttps,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    }),
  );

  return response;
}

export const config = {
  matcher: [
    // Run on everything except static assets, image optimisation and public/webhook
    // API routes (which perform their own server-side verification).
    "/((?!_next/static|_next/image|favicon.ico|api/portal|api/stripe/webhook|api/cron|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
