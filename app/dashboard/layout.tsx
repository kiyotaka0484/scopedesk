import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { MobileNav } from "@/components/dashboard/mobile-nav";
import { DashboardNavLinks } from "@/components/dashboard/nav-links";
import { ResetDemoButton } from "@/components/dashboard/reset-demo-button";
import { UserMenu } from "@/components/dashboard/user-menu";
import { Badge } from "@/components/ui/badge";
import { isDemoUserEmail } from "@/lib/demo/session";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

async function DashboardNavRight() {
  if (!isSupabaseConfigured()) redirect("/login");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, agency_name, plan_tier")
    .eq("id", user.id)
    .maybeSingle();

  const isDemo = isDemoUserEmail(user.email);

  return (
    <div className="flex items-center gap-2.5">
      {isDemo && (
        <>
          <Badge
            variant="outline"
            className="hidden border-amber-200 bg-amber-50 text-amber-800 sm:inline-flex"
          >
            Demo mode
          </Badge>
          <ResetDemoButton />
        </>
      )}
      <UserMenu
        fullName={profile?.full_name ?? null}
        agencyName={profile?.agency_name ?? null}
        email={user.email ?? "account@scopedesk.app"}
        planTier={profile?.plan_tier ?? "free"}
      />
    </div>
  );
}

function NavRightSkeleton() {
  return <div className="h-8 w-32 animate-pulse rounded-lg bg-zinc-100" />;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50/70">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-5">
            <Suspense fallback={<div className="size-7 md:hidden" />}>
              <MobileNav />
            </Suspense>
            <Logo href="/dashboard" />
            <span className="hidden h-4 w-px bg-zinc-200 md:inline-block" />
            <Suspense fallback={<div className="hidden h-8 w-56 animate-pulse rounded-lg bg-zinc-100 md:block" />}>
              <DashboardNavLinks />
            </Suspense>
          </div>

          <Suspense fallback={<NavRightSkeleton />}>
            <DashboardNavRight />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
