import "server-only";

import { revalidatePath, updateTag } from "next/cache";
import { headers } from "next/headers";

import { recordAuditEvent } from "@/lib/audit";
import { sendProposalToClientEmail } from "@/lib/email/notifications";
import { clientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FieldErrors } from "@/lib/validations";
import type { AuditEventType, Json } from "@/types/database";

export type PlanLimitCode =
  | "PLAN_LIMIT_PROJECTS"
  | "PLAN_LIMIT_CHANGE_ORDERS"
  | "PLAN_LIMIT_BRANDING"
  | "FORBIDDEN";

export type ActionResult<T = undefined> = {
  ok: boolean;
  status?: number;
  error?: string;
  code?: PlanLimitCode;
  fieldErrors?: FieldErrors;
  id?: string;
  data?: T;
};

export type SentDispatchInfo = {
  publicSlug: string;
  emailSent: boolean;
  emailReason?: string;
};

export async function requireAuthUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export function resolveAgencyActorName(
  profile: { agency_name?: string | null; full_name?: string | null } | null | undefined,
): string {
  return profile?.agency_name || profile?.full_name || "ScopeDesk Workspace";
}

export function invalidateWorkspace(
  userId: string,
  opts?: { projectId?: string; publicSlug?: string; includeLayout?: boolean },
) {
  updateTag(`workspace:${userId}`);
  if (opts?.projectId) updateTag(`project:${opts.projectId}`);
  if (opts?.publicSlug) updateTag(`portal:${opts.publicSlug}`);

  if (opts?.includeLayout) {
    revalidatePath("/dashboard", "layout");
  }
  revalidatePath("/dashboard");
  if (opts?.projectId) revalidatePath(`/dashboard/projects/${opts.projectId}`);
  if (opts?.publicSlug) revalidatePath(`/p/${opts.publicSlug}`);
}

export async function recordDashboardAuditEvent(
  logTag: string,
  params: {
    projectId: string;
    eventType: AuditEventType;
    actorName: string;
    metadata?: Record<string, Json | undefined>;
  },
): Promise<void> {
  try {
    const reqHeaders = await headers();
    // Service role needed: audit_events revokes INSERT from authenticated users so audit history cannot be forged;
    // callers must verify project ownership via requireOwnedProject() before invoking this helper.
    const admin = createAdminClient();
    if (!admin) return;
    await recordAuditEvent(admin, {
      projectId: params.projectId,
      eventType: params.eventType,
      actorName: params.actorName,
      ip: clientIp(reqHeaders),
      userAgent: reqHeaders.get("user-agent"),
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error(logTag, err);
  }
}

export async function dispatchSentNotificationAndAudit(params: {
  projectId: string;
  title: string;
  clientName: string;
  clientEmail: string | null;
  totalAmount: number;
  currency: string;
  publicSlug: string;
  agencyName: string;
  brandColor?: string | null;
}): Promise<SentDispatchInfo> {
  await recordDashboardAuditEvent("[dispatch-sent:audit]", {
    projectId: params.projectId,
    eventType: "sent",
    actorName: params.agencyName,
    metadata: { client_name: params.clientName },
  });

  if (!params.clientEmail) {
    return {
      publicSlug: params.publicSlug,
      emailSent: false,
      emailReason: "missing_email",
    };
  }

  const emailRes = await sendProposalToClientEmail({
    to: params.clientEmail,
    clientName: params.clientName,
    agencyName: params.agencyName,
    brandColor: params.brandColor,
    projectTitle: params.title,
    totalAmount: params.totalAmount,
    currency: params.currency,
    publicSlug: params.publicSlug,
  });

  return {
    publicSlug: params.publicSlug,
    emailSent: emailRes.sent,
    emailReason: emailRes.sent ? undefined : emailRes.reason,
  };
}
