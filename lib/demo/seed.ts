import "server-only";

import {
  buildChangeOrderInsertRows,
  buildDemoProjects,
  buildMilestoneInsertRows,
  buildScopeInsertRows,
} from "@/lib/demo/seed-data";
import { generatePublicSlug } from "@/lib/projects";
import type { AdminClient } from "@/lib/supabase/admin";

/** Inserts the sample workspace for `userId`. Uses the service-role client. */
export async function seedDemoWorkspace(admin: AdminClient, userId: string) {
  const { error: profileError } = await admin.from("profiles").upsert(
    {
      id: userId,
      full_name: "Alex Rivera",
      agency_name: "Northstar Studio",
      brand_color: "#4f46e5",
      currency: "USD",
      plan_tier: "free",
      is_demo: true,
    },
    { onConflict: "id" },
  );
  if (profileError) throw new Error(`Demo profile update failed: ${profileError.message}`);

  for (const spec of buildDemoProjects()) {
    const { data: project, error } = await admin
      .from("projects")
      .insert({
        ...spec.project,
        user_id: userId,
        public_slug: generatePublicSlug(spec.project.title),
      })
      .select("id")
      .single();
    if (error || !project) throw new Error(`Demo project insert failed: ${error?.message}`);

    const scopeRows = buildScopeInsertRows(project.id, spec.scope);
    const milestoneRows = buildMilestoneInsertRows(project.id, spec.milestones);
    const changeOrderRows = buildChangeOrderInsertRows(project.id, spec.changeOrders);

    const children = await Promise.all([
      scopeRows.length
        ? admin.from("scope_items").insert(scopeRows)
        : Promise.resolve({ error: null }),
      milestoneRows.length
        ? admin.from("milestones").insert(milestoneRows)
        : Promise.resolve({ error: null }),
      changeOrderRows.length
        ? admin.from("change_orders").insert(changeOrderRows)
        : Promise.resolve({ error: null }),
    ]);

    const failed = children.find((r) => r.error);
    if (failed?.error) throw new Error(`Demo seed failed: ${failed.error.message}`);
  }
}

/** Wipes and re-seeds the demo workspace (projects cascade to children). */
export async function resetDemoWorkspace(admin: AdminClient, userId: string) {
  const { error } = await admin.from("projects").delete().eq("user_id", userId);
  if (error) throw new Error(`Could not reset demo workspace: ${error.message}`);
  await seedDemoWorkspace(admin, userId);
}
