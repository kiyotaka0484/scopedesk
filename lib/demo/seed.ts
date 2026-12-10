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

  // Service role needed: seeds pre-signed/locked demo projects with signed_document_hash (blocked for end-user JWTs by triggers);
  // all rows are explicitly bound to this demo userId.
  let { error: projectsError } = await admin.from("projects").insert(projectRows);

  if (projectsError?.code === "23503") {
    // Service role needed: profiles.is_demo and plan_tier are excluded from authenticated grants; scoped to id = userId.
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

  // Service role needed: sets demo profile defaults (id = userId, is_demo = true) and bulk-inserts child items
  // plus tamper-evident audit_events scoped strictly to the 3 freshly created project UUIDs.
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
  // Service role needed: deletes locked demo projects (blocked for end-user JWTs by scope-lock triggers);
  // caller verifies profiles.is_demo = true first and delete is strictly scoped to user_id = userId.
  const { error } = await admin.from("projects").delete().eq("user_id", userId);
  if (error) throw new Error(`Could not reset demo workspace: ${error.message}`);
  await seedDemoWorkspace(admin, userId);
}
