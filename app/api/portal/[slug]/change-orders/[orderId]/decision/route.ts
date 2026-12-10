// AUTH: public by design (no-login client CO decision); capability = 128-bit unguessable slug + order.project_id match + rate limit (15/m) + Zod + atomic RPC guard
import { revalidatePath } from "next/cache";
import { after, NextResponse, type NextRequest } from "next/server";

import { recordAuditEvent } from "@/lib/audit";
import {
  buildCanonicalChangeOrderSnapshot,
  canDecideChangeOrder,
  computeSha256Hex,
} from "@/lib/audit-helpers";
import { notifyAgencyOwner } from "@/lib/email/notifications";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  changeOrderDecisionSchema,
  fieldErrorsFrom,
  publicSlugSchema,
  uuidSchema,
} from "@/lib/validations";
import type { PublicProject } from "@/types/portal";

type AtomicDecisionRpcResult =
  | {
      ok: true;
      change_order: PublicProject["change_orders"][number];
      milestone: PublicProject["milestones"][number] | null;
    }
  | {
      ok: false;
      status?: number;
      error?: string;
    };

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; orderId: string }> },
) {
  const { slug, orderId } = await params;
  const parsedSlug = publicSlugSchema.safeParse(slug);
  const parsedOrderId = uuidSchema.safeParse(orderId);

  if (!parsedSlug.success || !parsedOrderId.success) {
    return NextResponse.json({ ok: false, error: "Invalid change order link." }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent");
  const limit = await rateLimit(`co-decision:${ip}:${parsedSlug.data}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts. Please wait a minute and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsedBody = changeOrderDecisionSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please enter your full name to record this decision.",
        fieldErrors: fieldErrorsFrom(parsedBody.error),
      },
      { status: 400 },
    );
  }

  // Service role needed: anonymous portal clients have no auth session, and decide_change_order_atomic
  // is service_role-only so deciding a change order and inserting its milestone execute atomically.
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server approval service is not configured." },
      { status: 503 },
    );
  }

  const { data: project, error: lookupError } = await admin
    .from("projects")
    .select("id, public_slug, status, currency")
    .eq("public_slug", parsedSlug.data)
    .maybeSingle();

  if (lookupError) {
    console.error("[portal:co-decision:lookup]", lookupError);
    return NextResponse.json({ ok: false, error: "Could not load proposal." }, { status: 500 });
  }

  if (!project || project.public_slug !== parsedSlug.data) {
    return NextResponse.json({ ok: false, error: "Proposal not found." }, { status: 404 });
  }

  const { data: existingOrder, error: orderError } = await admin
    .from("change_orders")
    .select("id, project_id, title, description, added_amount, added_days, status, requested_by")
    .eq("id", parsedOrderId.data)
    .eq("project_id", project.id)
    .maybeSingle();

  if (orderError) {
    console.error("[portal:co-decision:order]", orderError);
    return NextResponse.json({ ok: false, error: "Could not load change order." }, { status: 500 });
  }

  // Explicit server-side relationship guard: order.project_id must match the slug-resolved project.
  if (!existingOrder || existingOrder.project_id !== project.id) {
    return NextResponse.json(
      { ok: false, error: "Change order not found for this proposal." },
      { status: 404 },
    );
  }

  const gate = canDecideChangeOrder(project.status, existingOrder);
  if (!gate.ok) {
    return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
  }

  const documentHash = computeSha256Hex(
    buildCanonicalChangeOrderSnapshot({
      orderId: existingOrder.id,
      projectId: project.id,
      title: existingOrder.title,
      description: existingOrder.description,
      addedAmount: existingOrder.added_amount,
      addedDays: existingOrder.added_days,
    }),
  );

  // Service role needed: execute decide_change_order_atomic (service_role-only RPC) scoped to both
  // verified project.id and parsedOrderId.data inside a single row-locked Postgres transaction.
  const { data: rpcRaw, error: rpcError } = await admin.rpc("decide_change_order_atomic", {
    p_project_id: project.id,
    p_order_id: parsedOrderId.data,
    p_decision: parsedBody.data.decision,
    p_signer_name: parsedBody.data.signerName,
  });

  if (rpcError || !rpcRaw || typeof rpcRaw !== "object" || Array.isArray(rpcRaw)) {
    console.error("[portal:co-decision:rpc]", rpcError);
    return NextResponse.json(
      { ok: false, error: "Could not record your decision." },
      { status: 500 },
    );
  }

  const rpcResult = rpcRaw as unknown as AtomicDecisionRpcResult;
  if (!rpcResult.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: rpcResult.error ?? "This change order is no longer awaiting a client decision.",
      },
      { status: rpcResult.status ?? 409 },
    );
  }

  const updated = rpcResult.change_order;
  const createdMilestone = rpcResult.milestone ?? null;

  const eventType =
    parsedBody.data.decision === "approved" ? "change_approved" : "change_rejected";

  const signatureEvent = await recordAuditEvent(admin, {
    projectId: project.id,
    eventType,
    actorName: parsedBody.data.signerName,
    ip,
    userAgent,
    documentHash,
    metadata: {
      change_order_id: updated.id,
      title: updated.title,
      added_amount: Number(updated.added_amount),
      added_days: updated.added_days,
      currency: project.currency,
      ...(createdMilestone ? { milestone_title: createdMilestone.title } : {}),
    },
  });

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${project.id}`);
  revalidatePath(`/p/${parsedSlug.data}`);

  after(async () => {
    await notifyAgencyOwner(admin, project.id, {
      type: eventType,
      actorName: parsedBody.data.signerName,
      changeOrderTitle: updated.title,
      addedAmount: Number(updated.added_amount),
      addedDays: updated.added_days,
    });
  });

  return NextResponse.json({
    ok: true,
    data: updated,
    milestone: createdMilestone,
    signatureEvent,
    message:
      parsedBody.data.decision === "approved"
        ? "Change order approved and added to the contract total and payment schedule."
        : "Change order declined.",
  });
}
