import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";

import { requireSupabasePublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Acts as the signed-in user, so every query is subject to RLS.
 *
 * Calls `await io()` first so Next.js 16 Partial Prefetching runtime prerenders
 * suspend cleanly before `@supabase/ssr` initializes its auth listener (which
 * reads `Date.now()` internally).
 */
export async function createClient() {
  await io();
  const { url, anonKey } = requireSupabasePublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Safe to ignore: the proxy refreshes sessions on every request.
        }
      },
    },
  });
}

/**
 * Request-memoized authenticated user lookup (verified with the Auth server).
 * Deduplicates `auth.getUser()` across layout and page Suspense boundaries
 * within the same render pass.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/**
 * Request-memoized profile lookup for the authenticated user.
 * Deduplicates `profiles` queries across DashboardLayout, banners, and pages.
 */
export const getCurrentProfile = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select(
      "id, full_name, agency_name, brand_color, currency, plan_tier, stripe_customer_id, subscription_status, current_period_end, is_demo",
    )
    .eq("id", user.id)
    .maybeSingle();

  return data;
});
