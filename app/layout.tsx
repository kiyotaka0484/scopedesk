import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";

import { Toaster } from "@/components/ui/sonner";
import { getAppUrl } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: "ScopeDesk — Proposals, scope protection and client approvals",
    template: "%s · ScopeDesk",
  },
  description:
    "Send polished proposals, lock the agreed scope with a client signature, and turn every extra request into a paid change order.",
  applicationName: "ScopeDesk",
  openGraph: {
    type: "website",
    siteName: "ScopeDesk",
    title: "ScopeDesk — Stop scope creep before it starts",
    description:
      "Client proposals, a scope-creep shield and a signature-ready approval portal for freelancers and boutique agencies.",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster theme="light" position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
