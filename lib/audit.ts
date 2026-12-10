import "server-only";

import { hashIpAddress } from "@/lib/audit-helpers";
import { getAuditSalt } from "@/lib/env";
import type { AdminClient } from "@/lib/supabase/admin";
import type { AuditEventType, Json } from "@/types/database";

export type RecordedAuditEvent = {
  id: string;
  event_type: AuditEventType;
  actor_name: string | null;
  document_hash: string | null;
  created_at: string;
};

export async function recordAuditEvent(
  admin: AdminClient,
  input: {
    projectId: string;
    eventType: AuditEventType;
    actorName?: string | null;
    ip?: string | null;
    userAgent?: string | null;
    documentHash?: string | null;
    metadata?: Json;
  },
): Promise<RecordedAuditEvent | null> {
  const ipHash = input.ip ? hashIpAddress(input.ip, getAuditSalt()) : null;
  const userAgent = input.userAgent ? input.userAgent.slice(0, 512) : null;

  // Service role needed: audit_events revokes INSERT from anon/authenticated so audit records remain tamper-evident.
  const { data, error } = await admin
    .from("audit_events")
    .insert({
      project_id: input.projectId,
      event_type: input.eventType,
      actor_name: input.actorName ?? null,
      ip_hash: ipHash,
      user_agent: userAgent,
      document_hash: input.documentHash ?? null,
      metadata: input.metadata ?? {},
    })
    .select("id, event_type, actor_name, document_hash, created_at")
    .single();

  if (error || !data) {
    console.error("[audit:insert]", input.eventType, error);
    return null;
  }

  return data;
}

/**
 * Records a deduplicated "viewed" audit event once per UTC calendar day
 * per (project_id, hashed client IP). Never throws.
 */
export async function recordDailyViewedEvent(
  admin: AdminClient,
  input: {
    projectId: string;
    ip: string;
    userAgent?: string | null;
  },
): Promise<void> {
  try {
    const ipHash = hashIpAddress(input.ip, getAuditSalt());
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);

    const { count, error } = await admin
      .from("audit_events")
      .select("id", { count: "exact", head: true })
      .eq("project_id", input.projectId)
      .eq("event_type", "viewed")
      .eq("ip_hash", ipHash)
      .gte("created_at", dayStart.toISOString());

    if (error) {
      console.error("[audit:viewed:check]", error);
      return;
    }

    if ((count ?? 0) > 0) return;

    await recordAuditEvent(admin, {
      projectId: input.projectId,
      eventType: "viewed",
      ip: input.ip,
      userAgent: input.userAgent,
      metadata: { utc_day: dayStart.toISOString().slice(0, 10) },
    });
  } catch (err) {
    console.error("[audit:viewed]", err);
  }
}
