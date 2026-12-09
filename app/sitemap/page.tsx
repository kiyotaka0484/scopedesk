import type { Metadata } from "next";
import Link from "next/link";

import { PublicPageShell } from "@/components/layout/public-page-shell";

export const metadata: Metadata = {
  title: "Sitemap",
  description: "Overview of public pages and resources available on ScopeDesk.",
};

const PUBLIC_LINKS = [
  { href: "/", label: "Home", description: "Product overview, interactive preview, and pricing." },
  { href: "/login", label: "Sign in", description: "Sign in to your agency workspace or launch a demo sandbox." },
  { href: "/signup", label: "Create account", description: "Start a free ScopeDesk agency workspace." },
  { href: "/forgot-password", label: "Forgot password", description: "Request a password recovery email." },
  { href: "/privacy", label: "Privacy Policy", description: "Data collected, processors, retention, and deletion." },
  { href: "/terms", label: "Terms of Service", description: "Service terms, billing, and e-signature disclaimer." },
  { href: "/contact", label: "Contact", description: "Reach support for help or privacy requests." },
];

export default function SitemapHtmlPage() {
  return (
    <PublicPageShell>
      <div className="space-y-8">
        <header className="space-y-2 border-b border-zinc-200 pb-6">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">Directory</p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Sitemap</h1>
          <p className="text-sm text-zinc-600">
            All public pages on ScopeDesk. Private agency dashboards and shared client proposal
            links are excluded from search indexing.
          </p>
        </header>

        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
          {PUBLIC_LINKS.map((item) => (
            <li
              key={item.href}
              className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <Link
                  href={item.href}
                  className="text-sm font-semibold text-zinc-950 hover:text-primary hover:underline"
                >
                  {item.label}
                </Link>
                <p className="text-xs text-zinc-500">{item.description}</p>
              </div>
              <span className="font-mono text-xs text-zinc-400">{item.href}</span>
            </li>
          ))}
        </ul>

        <p className="text-xs text-zinc-500">
          Looking for the XML sitemap for crawlers?{" "}
          <a
            href="/sitemap.xml"
            className="font-medium text-primary underline underline-offset-2"
          >
            View /sitemap.xml
          </a>
        </p>
      </div>
    </PublicPageShell>
  );
}
