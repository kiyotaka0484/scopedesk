import "server-only";

import { randomUUID } from "node:crypto";

import {
  assertValidSeedWorkspace,
  buildDemoProjects,
  buildProjectInsertRows,
} from "@/lib/demo/seed-data";
import { generatePublicSlug } from "@/lib/projects";
import type { AdminClient } from "@/lib/supabase/admin";

const DEMO_PROFILE_DEFAULTS = {
  full_name: "Alex Rivera",
  agency_name: "Northstar Studio",
  brand_color: "#4f46e5",
  currency: "USD",
  plan_tier: "free" as const,
  is_demo: true,
};

/**
 * Inserts the 3-project sample workspace for `userId` in 2 bulk network waves:
 *   Wave 1: single bulk INSERT of all 3 normalized project rows (pre-generated UUIDs)
 *   Wave 2: parallel bulk writes for profile defaults, all scope_items, all milestones,
 *           all change_orders, and all audit_events (1 call per table).
 *
 * Uses the service-role client. Falls back safely to creating the profile row first
 * if `projects.user_id` FK fails (e.g. if the auth signup trigger did not run).
 */
export async function seedDemoWorkspace(admin: AdminClient, userId: string) {
  const specs = buildDemoProjects();
  const batched = buildProjectInsertRows(userId, specs, generatePublicSlug, randomUUID);
  assertValidSeedWorkspace(batched);
  const { projectRows, scopeRows, milestoneRows, changeOrderRows, auditEventRows } = batched;

  let profileUpserted = false;

  // Wave 1: insert all 3 projects in a single bulk call.
  let { error: projectsError } = await admin.from("projects").insert(projectRows);

  if (projectsError?.code === "23503") {
    // Safety fallback if the profile row does not yet exist.
    const { error: profileError } = await admin
      .from("profiles")
      .upsert({ id: userId, ...DEMO_PROFILE_DEFAULTS }, { onConflict: "id" });
    if (profileError) {
      throw new Error(`Demo profile update failed: ${profileError.message}`);
    }
    profileUpserted = true;
    const retry = await admin.from("projects").insert(projectRows);
    projectsError = retry.error;
  }

  if (projectsError) {
    throw new Error(`Demo project insert failed: ${projectsError.message}`);
  }

  // Wave 2: update demo profile flags + bulk-insert all child rows in parallel.
  const wave2 = await Promise.all([
    profileUpserted
      ? Promise.resolve({ error: null })
      : admin
          .from("profiles")
          .upsert({ id: userId, ...DEMO_PROFILE_DEFAULTS }, { onConflict: "id" }),
    scopeRows.length
      ? admin.from("scope_items").insert(scopeRows)
      : Promise.resolve({ error: null }),
    milestoneRows.length
      ? admin.from("milestones").insert(milestoneRows)
      : Promise.resolve({ error: null }),
    changeOrderRows.length
      ? admin.from("change_orders").insert(changeOrderRows)
      : Promise.resolve({ error: null }),
    auditEventRows.length
      ? admin.from("audit_events").insert(auditEventRows)
      : Promise.resolve({ error: null }),
  ]);

  const failed = wave2.find((res) => res.error);
  if (failed?.error) {
    throw new Error(`Demo seed failed: ${failed.error.message}`);
  }
}

/** Wipes and re-seeds the demo workspace (projects cascade to children). */
export async function resetDemoWorkspace(admin: AdminClient, userId: string) {
  const { error } = await admin.from("projects").delete().eq("user_id", userId);
  if (error) throw new Error(`Could not reset demo workspace: ${error.message}`);
  await seedDemoWorkspace(admin, userId);
}
