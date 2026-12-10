// AUTH: public by design (no-login client sign-off); capability = 128-bit unguessable slug + rate limit (10/m) + Zod + atomic status='sent' lock guard
import { revalidatePath } from "next/cache";
import { after, NextResponse, type NextRequest } from "next/server";

import { recordAuditEvent } from "@/lib/audit";
import {
  buildCanonicalScopeSnapshot,
  canApproveProposal,
  computeSha256Hex,
} from "@/lib/audit-helpers";
import { notifyAgencyOwner } from "@/lib/email/notifications";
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

  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent");
  const limit = await rateLimit(`approve:${ip}:${parsedSlug.data}`, 10, 60_000);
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

  // Service role needed: anonymous portal clients have no auth session, and database triggers block
  // end-user JWTs from setting locked_at, approved_at, approved_by_name, or signed_document_hash.
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server signing service is not configured." },
      { status: 503 },
    );
  }

  const { data: project, error: lookupError } = await admin
    .from("projects")
    .select("id, public_slug, title, summary, total_amount, currency, status, locked_at")
    .eq("public_slug", parsedSlug.data)
    .maybeSingle();

  if (lookupError) {
    console.error("[portal:approve:lookup]", lookupError);
    return NextResponse.json({ ok: false, error: "Could not verify proposal." }, { status: 500 });
  }

  if (!project || project.public_slug !== parsedSlug.data) {
    return NextResponse.json({ ok: false, error: "Proposal not found." }, { status: 404 });
  }

  const gate = canApproveProposal(project.status, project.locked_at);
  if (!gate.ok) {
    return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
  }

  const [{ data: scopeItems, error: scopeError }, { data: milestones, error: milestonesError }] =
    await Promise.all([
      admin
        .from("scope_items")
        .select("title, description, type, sort_order")
        .eq("project_id", project.id),
      admin
        .from("milestones")
        .select("title, amount, due_date, sort_order")
        .eq("project_id", project.id),
    ]);

  if (scopeError || milestonesError) {
    console.error("[portal:approve:snapshot]", scopeError ?? milestonesError);
    return NextResponse.json({ ok: false, error: "Could not verify proposal terms." }, { status: 500 });
  }

  const canonicalSnapshot = buildCanonicalScopeSnapshot({
    title: project.title,
    summary: project.summary,
    totalAmount: project.total_amount,
    currency: project.currency,
    scopeItems: scopeItems ?? [],
    milestones: milestones ?? [],
  });
  const documentHash = computeSha256Hex(canonicalSnapshot);

  const now = new Date().toISOString();
  // Service role needed: locks proposal approval fields; strictly scoped to id + unique public_slug + status='sent' + locked_at IS NULL.
  const { data: updated, error: updateError } = await admin
    .from("projects")
    .update({
      status: "approved",
      approved_by_name: parsedBody.data.signerName,
      approved_at: now,
      locked_at: now,
      signed_document_hash: documentHash,
    })
    .eq("id", project.id)
    .eq("public_slug", parsedSlug.data)
    .eq("status", "sent")
    .is("locked_at", null)
    .select("id, status, approved_by_name, approved_at, locked_at, signed_document_hash")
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

  const signatureEvent = await recordAuditEvent(admin, {
    projectId: project.id,
    eventType: "approved",
    actorName: parsedBody.data.signerName,
    ip,
    userAgent,
    documentHash,
    metadata: {
      total_amount: project.total_amount,
      currency: project.currency,
    },
  });

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/projects/${project.id}`);
  revalidatePath(`/p/${parsedSlug.data}`);

  after(async () => {
    await notifyAgencyOwner(admin, project.id, {
      type: "approved",
      actorName: parsedBody.data.signerName,
      documentHash,
    });
  });

  return NextResponse.json({
    ok: true,
    data: updated,
    signatureEvent,
    message: "Scope signed and locked.",
  });
}
