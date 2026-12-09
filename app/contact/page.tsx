import type { Metadata } from "next";
import { Mail, MessageSquare, ShieldCheck } from "lucide-react";

import { ContactForm } from "@/components/contact/contact-form";
import { PublicPageShell } from "@/components/layout/public-page-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSiteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contact the ScopeDesk team for support, privacy or data-deletion requests, and Pro billing questions.",
};

export default function ContactPage() {
  const site = getSiteConfig();

  return (
    <PublicPageShell>
      <div className="space-y-8">
        <header className="space-y-2">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">Support</p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Contact Us</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-600">
            Questions about proposals, billing, or data-deletion requests? Send a note using the
            form below
            {site.supportEmail ? (
              <>
                {" "}
                or email{" "}
                <a
                  href={`mailto:${site.supportEmail}`}
                  className="font-medium text-primary underline underline-offset-2"
                >
                  {site.supportEmail}
                </a>{" "}
                directly
              </>
            ) : null}
            .
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs">
            <Mail className="size-4 text-primary" />
            <p className="mt-2 font-semibold text-zinc-950">Direct support</p>
            <p className="mt-0.5 text-zinc-600">
              {site.supportEmail ?? "Use the support form below"}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs">
            <MessageSquare className="size-4 text-primary" />
            <p className="mt-2 font-semibold text-zinc-950">Operator</p>
            <p className="mt-0.5 text-zinc-600">
              {site.companyName ?? site.productName}
              {site.jurisdiction ? ` · ${site.jurisdiction}` : ""}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs">
            <ShieldCheck className="size-4 text-primary" />
            <p className="mt-2 font-semibold text-zinc-950">Privacy requests</p>
            <p className="mt-0.5 text-zinc-600">Account export &amp; deletion on request</p>
          </div>
        </div>

        <Card className="border-zinc-200/90 bg-white shadow-2xs">
          <CardHeader className="border-b border-zinc-100 pb-4">
            <CardTitle className="text-base font-semibold text-zinc-950">Send a message</CardTitle>
            <CardDescription>
              Messages are stored securely and forwarded to our support inbox.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <ContactForm operatorName={site.companyName ?? site.productName} />
          </CardContent>
        </Card>
      </div>
    </PublicPageShell>
  );
}
