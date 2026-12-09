import { NextResponse, type NextRequest } from "next/server";

import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  changeOrderDecisionSchema,
  fieldErrorsFrom,
  publicSlugSchema,
  uuidSchema,
} from "@/lib/validations";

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

  const limit = rateLimit(`co-decision:${clientIp(request.headers)}:${parsedSlug.data}`, 15, 60_000);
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

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server approval service is not configured." },
      { status: 503 },
    );
  }

  const { data: project, error: lookupError } = await admin
    .from("projects")
    .select("id, status")
    .eq("public_slug", parsedSlug.data)
    .maybeSingle();

  if (lookupError) {
    console.error("[portal:co-decision:lookup]", lookupError);
    return NextResponse.json({ ok: false, error: "Could not load proposal." }, { status: 500 });
  }

  if (!project || project.status === "draft") {
    return NextResponse.json({ ok: false, error: "Proposal not found." }, { status: 404 });
  }

  if (project.status !== "approved") {
    return NextResponse.json(
      { ok: false, error: "Change orders can only be decided on active, signed projects." },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from("change_orders")
    .update({
      status: parsedBody.data.decision,
      approved_by_name: parsedBody.data.signerName,
      approved_at: now,
    })
    .eq("id", parsedOrderId.data)
    .eq("project_id", project.id)
    .eq("status", "pending")
    .eq("requested_by", "agency")
    .select(
      "id, title, description, added_amount, added_days, status, requested_by, requester_name, approved_by_name, approved_at, created_at",
    )
    .maybeSingle();

  if (updateError) {
    console.error("[portal:co-decision:update]", updateError);
    return NextResponse.json({ ok: false, error: "Could not record your decision." }, { status: 500 });
  }

  if (!updated) {
    return NextResponse.json(
      { ok: false, error: "This change order is no longer awaiting a client decision." },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: updated,
    message:
      parsedBody.data.decision === "approved"
        ? "Change order approved and added to contract total."
        : "Change order declined.",
  });
}
