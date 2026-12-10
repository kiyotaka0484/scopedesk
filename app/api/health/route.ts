// AUTH: public by design (read-only health probe returning { ok, db } with no secrets or PII)
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { connection, NextResponse } from "next/server";

import { getSupabasePublicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

export async function GET() {
  await connection();

  let db = false;

  try {
    // Service role needed (read-only head probe): verifies database reachability without an end-user session.
    const admin = createAdminClient();
    if (admin) {
      const { error } = await admin.from("projects").select("id", { head: true, count: "exact" }).limit(1);
      db = !error;
    } else {
      const env = getSupabasePublicEnv();
      if (env) {
        const anon = createSupabaseClient<Database>(env.url, env.anonKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        const { error } = await anon.rpc("get_public_project", {
          p_slug: "health-check-probe-0000",
        });
        db = !error;
      }
    }
  } catch {
    db = false;
  }

  return NextResponse.json(
    { ok: true, db },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
