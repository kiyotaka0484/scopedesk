import { NextResponse, type NextRequest } from "next/server";

import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  approveProposalSchema,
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

  const limit = rateLimit(`approve:${clientIp(request.headers)}:${parsedSlug.data}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts. Please wait a moment and try again." },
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

  const parsedBody = approveProposalSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please check your signature details.",
        fieldErrors: fieldErrorsFrom(parsedBody.error),
      },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server signing service is not configured." },
      { status: 503 },
    );
  }

  const { data: project, error: lookupError } = await admin
    .from("projects")
    .select("id, status, locked_at")
    .eq("public_slug", parsedSlug.data)
    .maybeSingle();

  if (lookupError) {
    console.error("[portal:approve:lookup]", lookupError);
    return NextResponse.json({ ok: false, error: "Could not verify proposal." }, { status: 500 });
  }

  if (!project || project.status === "draft") {
    return NextResponse.json({ ok: false, error: "Proposal not found." }, { status: 404 });
  }

  if (project.status !== "sent" || project.locked_at !== null) {
    return NextResponse.json(
      { ok: false, error: "This proposal has already been signed and locked." },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from("projects")
    .update({
      status: "approved",
      approved_by_name: parsedBody.data.signerName,
      approved_at: now,
      locked_at: now,
    })
    .eq("id", project.id)
    .eq("status", "sent")
    .is("locked_at", null)
    .select("id, status, approved_by_name, approved_at, locked_at")
    .maybeSingle();

  if (updateError) {
    console.error("[portal:approve:update]", updateError);
    return NextResponse.json({ ok: false, error: "Could not record signature." }, { status: 500 });
  }

  if (!updated) {
    return NextResponse.json(
      { ok: false, error: "This proposal has already been signed and locked." },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: updated,
    message: "Scope signed and locked.",
  });
}
