// AUTH: public by design (no-login client change request); capability = 128-bit unguessable slug + rate limit (10/m) + Zod + status='approved' state guard
import { revalidatePath } from "next/cache";
import { after, NextResponse, type NextRequest } from "next/server";

import { recordAuditEvent } from "@/lib/audit";
import { canRequestChangeOrder } from "@/lib/audit-helpers";
import { notifyAgencyOwner } from "@/lib/email/notifications";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  changeRequestSchema,
  fieldErrorsFrom,
  publicSlugSchema,
} from "@/lib/validations";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const parsedSlug = publicSlugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    return NextResponse.json({ ok: false, error: "Invalid proposal link." }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent");
  const limit = await rateLimit(`change-req:${ip}:${parsedSlug.data}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a minute before trying again." },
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

  const parsedBody = changeRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please check the change request details.",
        fieldErrors: fieldErrorsFrom(parsedBody.error),
      },
      { status: 400 },
    );
  }

  // Service role needed: anonymous portal clients have no auth session; inserts a single pending
  // client change request scoped strictly to the slug-resolved approved project_id.
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server change-order service is not configured." },
      { status: 503 },
    );
  }

  const { data: project, error: lookupError } = await admin
    .from("projects")
    .select("id, public_slug, status")
    .eq("public_slug", parsedSlug.data)
    .maybeSingle();

  if (lookupError) {
    console.error("[portal:change-req:lookup]", lookupError);
    return NextResponse.json({ ok: false, error: "Could not load proposal." }, { status: 500 });
  }

  if (!project || project.public_slug !== parsedSlug.data) {
    return NextResponse.json({ ok: false, error: "Proposal not found." }, { status: 404 });
  }

  const gate = canRequestChangeOrder(project.status);
  if (!gate.ok) {
    return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
  }

  // Service role needed: change_orders denies anon writes; inserts one client-requested row bound to project.id.
  const { data: inserted, error: insertError } = await admin
    .from("change_orders")
    .insert({
      project_id: project.id,
      title: parsedBody.data.title,
      description: parsedBody.data.description,
      added_amount: 0,
      added_days: 0,
      status: "pending",
      requested_by: "client",
      requester_name: parsedBody.data.requesterName,
    })
    .select(
      "id, title, description, added_amount, added_days, status, requested_by, requester_name, approved_by_name, approved_at, created_at",
    )
    .single();

  if (insertError || !inserted) {
    console.error("[portal:change-req:insert]", insertError);
    return NextResponse.json(
      { ok: false, error: "Could not submit your change request." },
      { status: 500 },
    );
  }

  await recordAuditEvent(admin, {
    projectId: project.id,
    eventType: "change_requested",
    actorName: parsedBody.data.requesterName,
    ip,
    userAgent,
    metadata: {
      change_order_id: inserted.id,
      title: inserted.title,
    },
  });

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${project.id}`);
  revalidatePath(`/p/${parsedSlug.data}`);

  after(async () => {
    await notifyAgencyOwner(admin, project.id, {
      type: "change_requested",
      actorName: parsedBody.data.requesterName,
      changeOrderTitle: inserted.title,
    });
  });

  return NextResponse.json(
    {
      ok: true,
      data: inserted,
      message: "Change request submitted to the agency for quoting.",
    },
    { status: 201 },
  );
}
