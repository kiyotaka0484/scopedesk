// AUTH: public by design (support contact form); per-IP rate limit (5/10m) + Zod + write-only service-role storage
import { after, NextResponse, type NextRequest } from "next/server";

import { hashIpAddress } from "@/lib/audit-helpers";
import { sendEmail } from "@/lib/email/send";
import { renderScopeDeskEmail } from "@/lib/email/template";
import { getAppUrl, getAuditSalt, getContactRecipientEmail } from "@/lib/env";
import { getSiteConfig } from "@/lib/site-config";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { contactMessageSchema, fieldErrorsFrom } from "@/lib/validations";

export async function POST(request: NextRequest) {
  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;

  const limit = await rateLimit(`contact:${ip}`, 5, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Too many messages sent recently. Please wait a few minutes and try again.",
      },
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
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  const parsed = contactMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please fix the highlighted fields before sending.",
        fieldErrors: fieldErrorsFrom(parsed.error),
      },
      { status: 400 },
    );
  }

  // Service role needed: contact_messages revokes all anon/authenticated grants so visitors cannot read other submissions.
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        ok: false,
        error: "Contact submissions are currently unavailable on this deployment.",
      },
      { status: 503 },
    );
  }

  const { name, email, subject, message } = parsed.data;
  // Service role needed: inserts a single Zod-validated support message into RLS-protected contact_messages.
  const { data: inserted, error: insertError } = await admin
    .from("contact_messages")
    .insert({
      name,
      email,
      subject,
      message,
      ip_hash: hashIpAddress(ip, getAuditSalt()),
      user_agent: userAgent,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    console.error("[contact:insert]", insertError);
    return NextResponse.json(
      { ok: false, error: "We couldn't save your message right now. Please try again shortly." },
      { status: 500 },
    );
  }

  const site = getSiteConfig();
  const supportEmail = getContactRecipientEmail() ?? site.supportEmail;
  if (supportEmail) {
    after(async () => {
      const { html, text } = renderScopeDeskEmail({
        preheader: `New contact message from ${name}: ${subject}`,
        agencyName: `${site.copyrightHolder} Support`,
        badge: "Contact Form",
        heading: subject,
        intro: `${name} (${email}) submitted a message through the ${site.productName} contact form:\n\n${message}`,
        summaryRows: [
          { label: "From", value: `${name} <${email}>` },
          { label: "Message ID", value: inserted.id },
        ],
        ctaLabel: `Open ${site.productName}`,
        ctaUrl: getAppUrl(),
        footerNote: `Reply directly to this email to respond to the sender.${site.supportEmail ? ` Support inbox: ${site.supportEmail}` : ""}`,
      });

      await sendEmail({
        to: supportEmail,
        replyTo: email,
        subject: `[${site.productName} Contact] ${subject}`,
        html,
        text,
      });
    });
  }

  return NextResponse.json(
    {
      ok: true,
      id: inserted.id,
      message: "Thanks for reaching out. Your message has been received.",
    },
    { status: 201 },
  );
}
