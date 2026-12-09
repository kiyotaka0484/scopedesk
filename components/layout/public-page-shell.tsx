import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { SiteFooter } from "@/components/layout/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentUser } from "@/lib/supabase/server";

function HeaderGuestActions() {
  return (
    <div className="flex items-center gap-2">
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        Sign in
      </Link>
      <Link href="/login?demo=1" className={buttonVariants({ variant: "default", size: "sm" })}>
        Try Demo
      </Link>
    </div>
  );
}

async function HeaderAuthActions() {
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
      <Link href="/dashboard" className={buttonVariants({ variant: "default", size: "sm" })}>
        Go to Dashboard
        <ArrowRight className="size-3.5" />
      </Link>
    );
  }

  return <HeaderGuestActions />;
}

export function PublicPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-950">
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-zinc-600 md:flex"
          >
            <Link href="/#features" className="transition-colors hover:text-zinc-950">
              Features
            </Link>
            <Link href="/#pricing" className="transition-colors hover:text-zinc-950">
              Pricing
            </Link>
            <Link href="/contact" className="transition-colors hover:text-zinc-950">
              Contact
            </Link>
          </nav>

          <Suspense fallback={<HeaderGuestActions />}>
            <HeaderAuthActions />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        {children}
      </main>

      <SiteFooter showMarketingLinks />
    </div>
  );
}
