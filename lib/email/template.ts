export type EmailSummaryRow = {
  label: string;
  value: string;
};

export type ScopeDeskEmailTemplateOptions = {
  preheader: string;
  agencyName: string;
  brandColor?: string | null;
  badge: string;
  heading: string;
  intro: string;
  summaryRows?: EmailSummaryRow[];
  ctaLabel: string;
  ctaUrl: string;
  footerNote?: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeBrandColor(color?: string | null): string {
  if (color && /^#[0-9A-Fa-f]{6}$/.test(color.trim())) {
    return color.trim();
  }
  return "#4f46e5";
}

/**
 * Renders an inline-styled, image-free HTML email and matching plain-text body
 * reused across all client & agency notifications.
 */
export function renderScopeDeskEmail(opts: ScopeDeskEmailTemplateOptions): {
  html: string;
  text: string;
} {
  const accent = safeBrandColor(opts.brandColor);
  const agency = escapeHtml(opts.agencyName);
  const badge = escapeHtml(opts.badge);
  const heading = escapeHtml(opts.heading);
  const intro = escapeHtml(opts.intro);
  const preheader = escapeHtml(opts.preheader);
  const ctaLabel = escapeHtml(opts.ctaLabel);
  const ctaUrl = escapeHtml(opts.ctaUrl);
  const footerNote = escapeHtml(
    opts.footerNote ?? "Sent via ScopeDesk — Proposals, Scope Protection & Client Approvals.",
  );

  const rowsHtml =
    opts.summaryRows && opts.summaryRows.length > 0
      ? `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border:1px solid #e4e4e7;border-radius:10px;border-collapse:separate;background-color:#fafafa;">
          ${opts.summaryRows
            .map(
              (row, index) => `
                <tr>
                  <td style="padding:10px 14px;font-size:13px;color:#71717a;${index > 0 ? "border-top:1px solid #e4e4e7;" : ""}">${escapeHtml(row.label)}</td>
                  <td align="right" style="padding:10px 14px;font-size:13px;font-weight:600;color:#09090b;${index > 0 ? "border-top:1px solid #e4e4e7;" : ""}">${escapeHtml(row.value)}</td>
                </tr>`,
            )
            .join("")}
        </table>`
      : "";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;">
            <tr>
              <td style="height:4px;background-color:${accent};font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 28px 24px 28px;">
                <p style="margin:0 0 12px 0;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:${accent};">
                  ${agency} &middot; ${badge}
                </p>
                <h1 style="margin:0 0 12px 0;font-size:21px;line-height:1.3;font-weight:700;color:#09090b;">
                  ${heading}
                </h1>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#3f3f46;">
                  ${intro}
                </p>
                ${rowsHtml}
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px 0;">
                  <tr>
                    <td style="border-radius:8px;background-color:${accent};">
                      <a href="${ctaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 20px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                        ${ctaLabel}
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:14px 0 0 0;font-size:12px;line-height:1.5;color:#71717a;word-break:break-all;">
                  If the button doesn&rsquo;t open, copy and paste this link:<br />
                  <a href="${ctaUrl}" style="color:${accent};text-decoration:underline;">${ctaUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background-color:#fafafa;border-top:1px solid #e4e4e7;font-size:11px;line-height:1.5;color:#71717a;">
                ${footerNote}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textRows =
    opts.summaryRows && opts.summaryRows.length > 0
      ? `\n${opts.summaryRows.map((r) => `- ${r.label}: ${r.value}`).join("\n")}\n`
      : "";

  const text = `${opts.agencyName} — ${opts.badge}

${opts.heading}

${opts.intro}
${textRows}
${opts.ctaLabel}: ${opts.ctaUrl}

---
${opts.footerNote ?? "Sent via ScopeDesk — Proposals, Scope Protection & Client Approvals."}
`;

  return { html, text };
}
