import type { Metadata } from "next";
import Link from "next/link";

import { PublicPageShell } from "@/components/layout/public-page-shell";
import { getSiteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms governing use of ScopeDesk, agency workspaces, client approval portals, subscriptions, and electronic sign-off records.",
};

export default function TermsPage() {
  const site = getSiteConfig();

  return (
    <PublicPageShell>
      <article className="space-y-8 text-sm leading-relaxed text-zinc-700">
        <header className="space-y-2 border-b border-zinc-200 pb-6">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">Legal</p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Terms of Service</h1>
          <p className="text-xs text-zinc-500">
            Last updated: {site.legalLastUpdated}
            {site.companyName ? ` · Operator: ${site.companyName}` : ""}
            {site.jurisdiction ? ` · Jurisdiction: ${site.jurisdiction}` : ""}
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">1. Acceptance of terms</h2>
          <p>
            By creating an account or using {site.productName} (operated by{" "}
            <strong>{site.operatorLabel}</strong>), you agree to these Terms of Service and our{" "}
            <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">
              Privacy Policy
            </Link>
            . If you use {site.productName} on behalf of an agency or company, you represent that
            you have authority to accept these terms on behalf of that organization.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">2. Your workspace &amp; content</h2>
          <p>
            You retain ownership of all proposals, scope items, pricing, and client records you
            create in {site.productName}. You are responsible for the accuracy of your proposals,
            maintaining the confidentiality of your login credentials, and ensuring you have
            permission to share proposal links or enter client contact details.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">
            3. Electronic-signature &amp; scope-lock disclaimer
          </h2>
          <p>
            {site.productName} provides technical workflow tools to present project scopes, lock
            approved proposal terms in our application database, and generate a timestamped SHA-256
            audit trail and printable Signature Certificate.{" "}
            <strong>{site.operatorLabel}</strong> is a software provider, not a law firm, and does
            not provide legal advice or guarantee that any electronic sign-off meets the statutory,
            evidentiary, or contract-formation requirements of a specific jurisdiction, industry, or
            transaction type. You and your clients are solely responsible for deciding whether a{" "}
            {site.productName} approval record is appropriate for your engagement and for obtaining
            independent legal advice where required.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">4. Subscriptions &amp; billing</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Free &amp; Pro plans:</strong> Free workspaces include up to 3 active projects
              and 1 change order per project. Paid Pro subscriptions unlock unlimited active
              projects, unlimited change orders, and custom portal brand colors.
            </li>
            <li>
              <strong>Payment processing:</strong> When paid subscriptions are enabled, billing is
              processed by Stripe on a recurring monthly or annual basis until cancelled.
            </li>
            <li>
              <strong>Failed payments &amp; cancellation:</strong> If a renewal payment fails, your
              workspace enters a temporary past-due grace period before downgrading to Free if the
              invoice remains unpaid or the subscription is cancelled. You may cancel anytime via
              the Stripe billing portal; access continues through the end of the current paid period.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">5. Acceptable use</h2>
          <p>
            You agree not to misuse {site.productName}, attempt to bypass plan limits or rate
            limits, forge client signatures, upload unlawful or malicious content, or interfere with
            other customers&apos; workspaces. Temporary demo sandboxes reset automatically after 24
            hours and must not be used to store real production agreements.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">
            6. Availability, warranties &amp; liability
          </h2>
          <p>
            {site.productName} is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
            without warranties of any kind, express or implied. To the maximum extent permitted by
            law in <strong>{site.jurisdictionLabel}</strong>, <strong>{site.operatorLabel}</strong>{" "}
            is not liable for indirect, incidental, special, or consequential damages, or for
            disputes between an agency and its clients arising from underlying project engagements.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-950">
            7. Termination &amp; governing law
          </h2>
          <p>
            You may stop using {site.productName} and request account deletion at any time{" "}
            {site.supportEmail ? (
              <>
                by contacting{" "}
                <a
                  href={`mailto:${site.supportEmail}`}
                  className="font-medium text-primary underline underline-offset-2"
                >
                  {site.supportEmail}
                </a>
              </>
            ) : (
              <>
                via our{" "}
                <Link
                  href="/contact"
                  className="font-medium text-primary underline underline-offset-2"
                >
                  contact page
                </Link>
              </>
            )}
            . We may suspend or terminate accounts that violate these terms. These terms are
            governed by the laws of <strong>{site.jurisdictionLabel}</strong>.
          </p>
        </section>
      </article>
    </PublicPageShell>
  );
}
