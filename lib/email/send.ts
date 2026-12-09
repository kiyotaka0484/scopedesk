import "server-only";

import { z } from "zod";

import { DEMO_EMAIL_DOMAIN } from "@/lib/demo/session";
import { getResendConfig } from "@/lib/env";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

export type SendEmailResult =
  | { sent: true; id?: string; provider: "resend" }
  | {
      sent: false;
      reason: "not_configured" | "invalid_recipient" | "provider_error";
      error?: string;
    };

const recipientSchema = z.email().trim().toLowerCase();

function validRecipients(input: string | string[]): string[] {
  const list = Array.isArray(input) ? input : [input];
  const valid: string[] = [];
  for (const raw of list) {
    const parsed = recipientSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (parsed.data.endsWith(`@${DEMO_EMAIL_DOMAIN}`)) continue;
    if (parsed.data.endsWith(".example")) continue;
    valid.push(parsed.data);
  }
  return valid;
}

/**
 * Provider-agnostic transactional email helper.
 * Currently backed by Resend when RESEND_API_KEY and EMAIL_FROM are set.
 * Never throws: returns `{ sent: false, reason }` if unconfigured or on error.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const config = getResendConfig();
  if (!config) {
    return { sent: false, reason: "not_configured" };
  }

  const recipients = validRecipients(input.to);
  if (recipients.length === 0) {
    return { sent: false, reason: "invalid_recipient" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: recipients,
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      console.error("[email:resend]", res.status, bodyText.slice(0, 300));
      return {
        sent: false,
        reason: "provider_error",
        error: `Email provider returned ${res.status}`,
      };
    }

    const payload = (await res.json().catch(() => ({}))) as { id?: string };
    return { sent: true, id: payload.id, provider: "resend" };
  } catch (err) {
    console.error("[email:send]", err);
    return {
      sent: false,
      reason: "provider_error",
      error: err instanceof Error ? err.message : "Email request failed",
    };
  }
}
