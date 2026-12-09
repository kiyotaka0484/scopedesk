import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getSupabasePublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Privileged Supabase client (bypasses RLS). SERVER ONLY.
 *
 * Used exclusively by Route Handlers / Server Actions that have already
 * performed their own validation and authorization checks:
 *   - recording client signatures on the public portal
 *   - provisioning and seeding the demo workspace
 *
 * Returns null when SUPABASE_SERVICE_ROLE_KEY is not configured so callers can
 * respond with a clear 503 instead of crashing.
 */
export function createAdminClient() {
  const env = getSupabasePublicEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env || !serviceRoleKey) return null;

  return createSupabaseClient<Database>(env.url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;
