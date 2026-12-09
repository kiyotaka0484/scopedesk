import type { Metadata } from "next";
import Link from "next/link";

import { PublicPageShell } from "@/components/layout/public-page-shell";
import { getSiteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How ScopeDesk collects, stores, processes, and deletes account data, client proposals, and timestamped signature records.",
};

export default function PrivacyPage() {
  const site = getSiteConfig();

  return (
    <PublicPageShell>
      <article className="space-y-8 text-sm leading-relaxed text-zinc-700">
        <header className="space-y-2 border-b border-zinc-200 pb-6">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">Legal</p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Privacy Policy</h1>
          <p className="text-xs text-zinc-500">
            Last updated: {site.legalLastUpdated}
            {site.companyName ? ` · Operator: ${site.companyName}` : ""}
            {site.jurisdiction ? ` · Jurisdiction: ${site.jurisdiction}` : ""}
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">1. Who we are</h2>
          <p>
            This Privacy Policy explains how <strong>{site.operatorLabel}</strong> (&ldquo;we&rdquo;,
            &ldquo;us&rdquo;) collects, uses, and protects personal data when you visit{" "}
            {site.productName}, create an agency workspace, review or sign a proposal in a client
            portal, or contact us. If you have questions or privacy requests,{" "}
            {site.supportEmail ? (
              <>
                email us at{" "}
                <a
                  href={`mailto:${site.supportEmail}`}
                  className="font-medium text-primary underline underline-offset-2"
                >
                  {site.supportEmail}
                </a>{" "}
                or use our{" "}
              </>
            ) : (
              <>reach out through our </>
            )}
            <Link href="/contact" className="font-medium text-primary underline underline-offset-2">
              contact page
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">2. Data we collect</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Account &amp; workspace profile data:</strong> your name, work email address,
              agency/studio name, preferred currency, brand color, and authentication credentials
              (passwords are hashed and managed by our authentication provider).
            </li>
            <li>
              <strong>Proposal &amp; project records:</strong> project titles, summaries, client
              names, optional client email addresses, deliverables, out-of-scope exclusions,
              milestone schedules, and change orders created inside a workspace.
            </li>
            <li>
              <strong>Signature &amp; audit trail metadata:</strong> when a client views a shared
              portal link, signs a proposal, or approves/declines/requests a change order, we record
              the typed signer name, UTC timestamp, a SHA-256 cryptographic hash of the canonical
              scope snapshot, browser user-agent string, and a one-way salted SHA-256 hash of the
              client IP address (we do not store raw IP addresses in the audit log).
            </li>
            <li>
              <strong>Billing data:</strong> subscription status, plan tier, renewal period end
              dates, and Stripe customer identifiers. Payment card numbers are collected and
              processed directly by Stripe and never touch our servers.
            </li>
            <li>
              <strong>Contact form messages:</strong> your name, email address, subject, message
              content, and anti-abuse metadata submitted via <code>/contact</code>.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">3. Service providers (sub-processors)</h2>
          <p>We rely on trusted infrastructure providers to operate {site.productName}:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Supabase:</strong> PostgreSQL database hosting, row-level security, and user
              authentication.
            </li>
            <li>
              <strong>Stripe:</strong> subscription checkout, billing portal, invoicing, and payment
              processing (when paid billing is enabled).
            </li>
            <li>
              <strong>Resend:</strong> transactional email delivery for proposal links, signature
              notifications, and contact inquiries (when email delivery is enabled).
            </li>
            <li>
              <strong>Optional AI provider (OpenAI or Google Gemini):</strong> only if enabled by
              the workspace operator for live AI Scope Drafter requests; pasted briefs are sent to
              the configured provider solely to return structured proposal fields.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">4. How we use your data</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Provide, secure, and maintain agency workspaces and no-login client portals.</li>
            <li>
              Maintain tamper-evident audit logs and printable SHA-256 signature certificates for
              proposals and change orders.
            </li>
            <li>Send requested transactional notifications and password-recovery links.</li>
            <li>Prevent abuse through rate limiting and enforce plan allowances.</li>
            <li>Respond to support, billing, and data-deletion requests.</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">5. Retention &amp; deletion</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Active workspaces:</strong> we retain account and proposal records while your
              account remains active so you and your clients can access signed scope records.
            </li>
            <li>
              <strong>Demo sandboxes:</strong> temporary demo workspaces created via the one-click
              demo are automatically purged after 24 hours along with all associated sample data.
            </li>
            <li>
              <strong>Contact messages:</strong> retained as needed to resolve your inquiry and
              maintain support records.
            </li>
            <li>
              <strong>Deletion on request:</strong> you may delete individual proposals directly
              from your dashboard, or request full account and personal data deletion at any time{" "}
              {site.supportEmail ? (
                <>
                  by emailing{" "}
                  <a
                    href={`mailto:${site.supportEmail}`}
                    className="font-medium text-primary underline underline-offset-2"
                  >
                    {site.supportEmail}
                  </a>
                </>
              ) : (
                <>
                  through our{" "}
                  <Link
                    href="/contact"
                    className="font-medium text-primary underline underline-offset-2"
                  >
                    contact page
                  </Link>
                </>
              )}
              . We will verify ownership and process deletion requests within 30 days unless
              retention is required by applicable law in {site.jurisdictionLabel}.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">
            6. Electronic signatures &amp; audit records
          </h2>
          <p>
            {site.productName} stores electronic sign-off records (signer name, UTC timestamp,
            SHA-256 scope hash, and audit event history) so agencies and clients share a clear
            written record of what was approved. Recording a signature in {site.productName} does
            not constitute legal advice. Please review our{" "}
            <Link href="/terms" className="font-medium text-primary underline underline-offset-2">
              Terms of Service
            </Link>{" "}
            for electronic-signature disclaimers.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">7. Contact &amp; privacy rights</h2>
          <p>
            Depending on your location (including {site.jurisdictionLabel}), you may have rights to
            access, correct, export, or delete personal data we hold about you.{" "}
            {site.supportEmail ? (
              <>
                Reach out to{" "}
                <a
                  href={`mailto:${site.supportEmail}`}
                  className="font-medium text-primary underline underline-offset-2"
                >
                  {site.supportEmail}
                </a>{" "}
                or submit a request via{" "}
              </>
            ) : (
              <>Submit a request anytime via </>
            )}
            <Link href="/contact" className="font-medium text-primary underline underline-offset-2">
              our contact form
            </Link>
            .
          </p>
        </section>
      </article>
    </PublicPageShell>
  );
}
