import "server-only";

import { headers } from "next/headers";

import { recordAuditEvent } from "@/lib/audit";
import { requireOwnedProject } from "@/lib/auth/require-owned-project";
import {
  canSetMilestoneStatus,
  canToggleDeliverable,
  mapMilestoneDbError,
} from "@/lib/project-rules";
import { clientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { toggleScopeItemSchema, updateMilestoneStatusSchema } from "@/lib/validations";
import type { MilestoneStatus, ProjectStatus } from "@/types/database";

import { invalidateWorkspace, resolveAgencyActorName, type ActionResult } from "./shared";

export async function toggleScopeItemImpl(formData: FormData): Promise<ActionResult> {
  const parsed = toggleScopeItemSchema.safeParse({
    itemId: formData.get("itemId"),
    projectId: formData.get("projectId"),
    completed: formData.get("completed"),
  });

  if (!parsed.success) {
    return { ok: false, error: "Invalid deliverable update." };
  }

  const { itemId, projectId, completed } = parsed.data;

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership before mutating.
  const ownership = await requireOwnedProject<{
    id: string;
    status: ProjectStatus;
    public_slug: string;
  }>(projectId, { select: "id, status, public_slug" });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project } = ownership;

  const gate = canToggleDeliverable(project.status);
  if (!gate.ok) {
    return { ok: false, error: gate.error };
  }

  const { error } = await supabase
    .from("scope_items")
    .update({ is_completed: completed })
    .eq("id", itemId)
    .eq("project_id", project.id)
    .eq("type", "deliverable");

  if (error) {
    console.error("[toggle-scope-item]", error);
    return { ok: false, error: "Could not update deliverable status." };
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true };
}

export async function updateMilestoneStatusImpl(input: {
  milestoneId: string;
  projectId: string;
  status: MilestoneStatus;
}): Promise<ActionResult> {
  const parsed = updateMilestoneStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid milestone status." };

  const { milestoneId, projectId, status } = parsed.data;

  // (a) Authenticate via supabase.auth.getUser() and (b) verify project ownership before mutating or auditing.
  const ownership = await requireOwnedProject<{
    id: string;
    status: ProjectStatus;
    currency: string | null;
    public_slug: string;
    milestones?: Array<{ id: string; title: string; amount: number; status: MilestoneStatus }>;
  }>(projectId, {
    select: "id, status, currency, public_slug, milestones(id, title, amount, status)",
  });
  if (!ownership.ok) {
    return { ok: false, status: ownership.status, error: ownership.error };
  }

  const { supabase, user, project } = ownership;

  const gate = canSetMilestoneStatus(project.status, status);
  if (!gate.ok) {
    return { ok: false, error: gate.error };
  }

  const projectMilestones = Array.isArray(project.milestones) ? project.milestones : [];
  const previousMilestone = projectMilestones.find((m) => m.id === milestoneId) ?? null;

  const { data: updated, error } = await supabase
    .from("milestones")
    .update({ status })
    .eq("id", milestoneId)
    .eq("project_id", project.id)
    .select("id, title, amount, status")
    .maybeSingle();

  if (error) {
    console.error("[update-milestone-status]", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
      projectId,
      milestoneId,
      status,
    });
    return { ok: false, error: mapMilestoneDbError(error) };
  }

  if (!updated) {
    return { ok: false, error: "Milestone not found on this project." };
  }

  // (c) Only after ownership verification and successful user-scoped update, append audit event.
  if (!previousMilestone || previousMilestone.status !== status) {
    try {
      // Service role needed: audit_events revokes INSERT from authenticated users so audit logs are tamper-evident.
      const admin = createAdminClient();
      if (admin) {
        const [reqHeaders, profileRes] = await Promise.all([
          headers(),
          admin
            .from("profiles")
            .select("agency_name, full_name")
            .eq("id", user.id)
            .maybeSingle(),
        ]);

        await recordAuditEvent(admin, {
          projectId: project.id,
          eventType: status === "paid" ? "milestone_paid" : "milestone_status_changed",
          actorName: resolveAgencyActorName(profileRes.data),
          ip: clientIp(reqHeaders),
          userAgent: reqHeaders.get("user-agent"),
          metadata: {
            milestone_id: milestoneId,
            milestone_title: updated.title ?? previousMilestone?.title ?? "Milestone",
            amount: Number(updated.amount ?? previousMilestone?.amount ?? 0),
            currency: project.currency ?? "USD",
            previous_status: previousMilestone?.status ?? null,
            status,
          },
        });
      }
    } catch (err) {
      console.error("[update-milestone-status:audit]", err);
    }
  }

  invalidateWorkspace(user.id, { projectId: project.id, publicSlug: project.public_slug });
  return { ok: true };
}
