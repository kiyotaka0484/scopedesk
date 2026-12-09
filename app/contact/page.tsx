import type { Metadata } from "next";
import { Mail, MessageSquare, ShieldCheck } from "lucide-react";

import { ContactForm } from "@/components/contact/contact-form";
import { PublicPageShell } from "@/components/layout/public-page-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contact the ScopeDesk team for support, privacy or data-deletion requests, and Pro billing questions.",
};

export default function ContactPage() {
  return (
    <PublicPageShell>
      <div className="space-y-8">
        <header className="space-y-2">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">Support</p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Contact Us</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-600">
            Questions about proposals, billing, or data-deletion requests? Send a note using the
            form below or email <strong className="text-zinc-900">[SUPPORT EMAIL]</strong> directly.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs">
            <Mail className="size-4 text-primary" />
            <p className="mt-2 font-semibold text-zinc-950">Direct email</p>
            <p className="mt-0.5 text-zinc-600">[SUPPORT EMAIL]</p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs">
            <MessageSquare className="size-4 text-primary" />
            <p className="mt-2 font-semibold text-zinc-950">Operator</p>
            <p className="mt-0.5 text-zinc-600">[COMPANY NAME] · [JURISDICTION]</p>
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
            <ContactForm />
          </CardContent>
        </Card>
      </div>
    </PublicPageShell>
  );
}
