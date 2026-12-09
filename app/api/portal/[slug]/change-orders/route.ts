import { NextResponse, type NextRequest } from "next/server";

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

  const limit = rateLimit(`change-req:${clientIp(request.headers)}:${parsedSlug.data}`, 10, 60_000);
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

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server change-order service is not configured." },
      { status: 503 },
    );
  }

  const { data: project, error: lookupError } = await admin
    .from("projects")
    .select("id, status")
    .eq("public_slug", parsedSlug.data)
    .maybeSingle();

  if (lookupError) {
    console.error("[portal:change-req:lookup]", lookupError);
    return NextResponse.json({ ok: false, error: "Could not load proposal." }, { status: 500 });
  }

  if (!project || project.status === "draft") {
    return NextResponse.json({ ok: false, error: "Proposal not found." }, { status: 404 });
  }

  if (project.status !== "approved") {
    return NextResponse.json(
      {
        ok: false,
        error:
          project.status === "sent"
            ? "Sign and lock the base scope before submitting change requests."
            : "Completed projects cannot accept new change requests.",
      },
      { status: 409 },
    );
  }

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

  return NextResponse.json(
    {
      ok: true,
      data: inserted,
      message: "Change request submitted to the agency for quoting.",
    },
    { status: 201 },
  );
}
