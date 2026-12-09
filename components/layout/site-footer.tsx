import { cacheLife } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { isSupabaseConfigured } from "@/lib/env";
import { getSiteConfig } from "@/lib/site-config";
import { getCurrentUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

function FooterGuestLinks() {
  return (
    <>
      <Link href="/login" className="transition-colors hover:text-zinc-900">
        Sign in
      </Link>
      <Link href="/signup" className="transition-colors hover:text-zinc-900">
        Create account
      </Link>
    </>
  );
}

async function FooterAuthLinks() {
  let signedIn = false;
  if (isSupabaseConfigured()) {
    try {
      const user = await getCurrentUser();
      signedIn = Boolean(user);
    } catch {
      signedIn = false;
    }
  }

  if (signedIn) {
    return (
      <Link href="/dashboard" className="font-medium text-zinc-900 transition-colors hover:text-primary">
        Go to Dashboard
      </Link>
    );
  }

  return <FooterGuestLinks />;
}

export function SiteFooter({
  showMarketingLinks = false,
  showAuthLinks = true,
  maxWidthClass = "max-w-6xl",
  className,
}: {
  showMarketingLinks?: boolean;
  showAuthLinks?: boolean;
  maxWidthClass?: string;
  className?: string;
}) {
  const site = getSiteConfig();

  return (
    <footer className={cn("border-t border-zinc-200/80 bg-white py-8", className)}>
      <div
        className={cn(
          "mx-auto flex flex-col gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6",
          maxWidthClass,
        )}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Logo />
          <span className="text-zinc-300" aria-hidden="true">
            ·
          </span>
          <span>
            &copy;{" "}
            <Suspense fallback="2026">
              <CopyrightYear />
            </Suspense>{" "}
            {site.copyrightHolder}. All rights reserved.
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-5 gap-y-2"
        >
          {showMarketingLinks && (
            <>
              <Link href="/#features" className="transition-colors hover:text-zinc-900">
                Features
              </Link>
              <Link href="/#how-it-works" className="transition-colors hover:text-zinc-900">
                How it works
              </Link>
              <Link href="/#pricing" className="transition-colors hover:text-zinc-900">
                Pricing
              </Link>
            </>
          )}

          <Link href="/privacy" className="transition-colors hover:text-zinc-900">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-zinc-900">
            Terms
          </Link>
          <Link href="/contact" className="transition-colors hover:text-zinc-900">
            Contact
          </Link>
          <Link href="/sitemap" className="transition-colors hover:text-zinc-900">
            Sitemap
          </Link>

          {showAuthLinks && (
            <Suspense fallback={<FooterGuestLinks />}>
              <FooterAuthLinks />
            </Suspense>
          )}
        </nav>
      </div>
    </footer>
  );
}
