import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next.js 16 Proxy (formerly `middleware.ts`).
 * Refreshes Supabase auth cookies and guards /dashboard routes.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Run on everything except static assets, image optimisation and public/webhook
    // API routes (which perform their own server-side verification).
    "/((?!_next/static|_next/image|favicon.ico|api/portal|api/stripe/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
