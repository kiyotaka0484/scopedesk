import "server-only";

import { headers } from "next/headers";

import { recordAuditEvent } from "@/lib/audit";
import {
  canSetMilestoneStatus,
  canToggleDeliverable,
  mapMilestoneDbError,
} from "@/lib/project-rules";
import { clientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { toggleScopeItemSchema, updateMilestoneStatusSchema } from "@/lib/validations";
import type { MilestoneStatus } from "@/types/database";

import {
  invalidateWorkspace,
  requireAuthUser,
  resolveAgencyActorName,
  type ActionResult,
} from "./shared";

export async function toggleScopeItemImpl(formData: FormData): Promise<ActionResult> {
  const parsed = toggleScopeItemSchema.safeParse({
    itemId: formData.get("itemId"),
    projectId: formData.get("projectId"),
    completed: formData.get("completed"),
  });

  if (!parsed.success) {
    return { ok: false, error: "Invalid deliverable update." };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { itemId, projectId, completed } = parsed.data;

  const { data: project, error: projectLookupError } = await supabase
    .from("projects")
    .select("id, status, public_slug")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (projectLookupError || !project) {
    return { ok: false, error: "Project not found." };
  }

  const gate = canToggleDeliverable(project.status);
  if (!gate.ok) {
    return { ok: false, error: gate.error };
  }

  const { error } = await supabase
    .from("scope_items")
    .update({ is_completed: completed })
    .eq("id", itemId)
    .eq("project_id", projectId)
    .eq("type", "deliverable");

  if (error) {
    console.error("[toggle-scope-item]", error);
    return { ok: false, error: "Could not update deliverable status." };
  }

  invalidateWorkspace(user.id, { projectId, publicSlug: project.public_slug });
  return { ok: true };
}

export async function updateMilestoneStatusImpl(input: {
  milestoneId: string;
  projectId: string;
  status: MilestoneStatus;
}): Promise<ActionResult> {
  const parsed = updateMilestoneStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid milestone status." };

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { milestoneId, projectId, status } = parsed.data;

  const { data: project, error: projectLookupError } = await supabase
    .from("projects")
    .select("id, status, currency, public_slug, milestones(id, title, amount, status)")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (projectLookupError || !project) {
    return { ok: false, error: "Project not found." };
  }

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
    .eq("project_id", projectId)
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

  if (!previousMilestone || previousMilestone.status !== status) {
    try {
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
          projectId,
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

  invalidateWorkspace(user.id, { projectId, publicSlug: project.public_slug });
  return { ok: true };
}
