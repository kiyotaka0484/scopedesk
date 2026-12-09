/**
 * Central site identity & legal configuration sourced from public environment
 * variables. Never renders raw bracket placeholders like `[COMPANY NAME]` when
 * an operator has not configured optional branding/legal variables yet.
 */

export const LEGAL_LAST_UPDATED = "December 9, 2026";
export const PRODUCT_NAME = "ScopeDesk";

const COMPANY_PLACEHOLDERS = new Set([
  "",
  "[COMPANY NAME]",
  "Your Company LLC",
  "Your Agency Name",
]);

const SUPPORT_EMAIL_PLACEHOLDERS = new Set([
  "",
  "[SUPPORT EMAIL]",
  "support@yourdomain.com",
]);

const JURISDICTION_PLACEHOLDERS = new Set([
  "",
  "[JURISDICTION]",
  "State of Delaware, United States",
]);

export type SiteConfig = {
  productName: string;
  /** Configured legal entity name, or null if not set. */
  companyName: string | null;
  /** Safe prose display for legal pages (falls back to neutral operator wording). */
  operatorLabel: string;
  /** Copyright owner shown in footers and email footers. */
  copyrightHolder: string;
  /** Configured support email address, or null if not set. */
  supportEmail: string | null;
  /** Configured legal jurisdiction, or null if not set. */
  jurisdiction: string | null;
  /** Safe prose display for governing law clauses. */
  jurisdictionLabel: string;
  /** Last-updated date for Privacy Policy and Terms of Service. */
  legalLastUpdated: string;
};

function cleanValue(raw: string | undefined, placeholders: Set<string>): string | null {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed || placeholders.has(trimmed)) return null;
  // Guard against accidental bracket placeholders passed via env vars.
  if (/^\[.+\]$/.test(trimmed)) return null;
  return trimmed;
}

export function getSiteConfig(env?: {
  companyName?: string;
  supportEmail?: string;
  jurisdiction?: string;
}): SiteConfig {
  const companyName = cleanValue(
    env !== undefined ? env.companyName : process.env.NEXT_PUBLIC_COMPANY_NAME,
    COMPANY_PLACEHOLDERS,
  );
  const supportEmail = cleanValue(
    env !== undefined ? env.supportEmail : process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
    SUPPORT_EMAIL_PLACEHOLDERS,
  );
  const jurisdiction = cleanValue(
    env !== undefined ? env.jurisdiction : process.env.NEXT_PUBLIC_LEGAL_JURISDICTION,
    JURISDICTION_PLACEHOLDERS,
  );

  return {
    productName: PRODUCT_NAME,
    companyName,
    operatorLabel: companyName ?? "the operator of this site",
    copyrightHolder: companyName ?? PRODUCT_NAME,
    supportEmail,
    jurisdiction,
    jurisdictionLabel: jurisdiction ?? "the applicable jurisdiction of the site operator",
    legalLastUpdated: LEGAL_LAST_UPDATED,
  };
}

export function defaultEmailFooterNote(config = getSiteConfig()): string {
  const parts = [`Sent via ${config.productName}`];
  if (config.companyName && config.companyName !== config.productName) {
    parts.push(`operated by ${config.companyName}`);
  }
  const base = `${parts.join(", ")} — Proposals, Scope Protection & Client Approvals.`;
  return config.supportEmail ? `${base} Support: ${config.supportEmail}` : base;
}
