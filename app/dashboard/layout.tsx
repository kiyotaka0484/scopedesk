import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AlertTriangle } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { DemoSandboxBanner } from "@/components/dashboard/demo-sandbox-banner";
import { MobileNav } from "@/components/dashboard/mobile-nav";
import { DashboardNavLinks } from "@/components/dashboard/nav-links";
import { UserMenu } from "@/components/dashboard/user-menu";
import { Badge } from "@/components/ui/badge";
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
    .select("full_name, agency_name, plan_tier, is_demo")
    .eq("id", user.id)
    .maybeSingle();

  const isDemo = Boolean(profile?.is_demo);

  return (
    <div className="flex items-center gap-2.5">
      {isDemo && (
        <Badge
          variant="outline"
          className="hidden border-amber-200 bg-amber-50 text-amber-800 sm:inline-flex"
        >
          Demo sandbox
        </Badge>
      )}
      <UserMenu
        fullName={profile?.full_name ?? null}
        agencyName={profile?.agency_name ?? null}
        email={user.email ?? ""}
        planTier={profile?.plan_tier ?? "free"}
        isDemo={isDemo}
      />
    </div>
  );
}

async function DemoSandboxBannerSlot() {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_demo, subscription_status")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_demo && profile?.subscription_status !== "past_due") return null;

  return (
    <>
      {profile?.is_demo && <DemoSandboxBanner />}
      {profile?.subscription_status === "past_due" && (
        <div
          role="alert"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-3.5 shrink-0 text-amber-700" />
              <span>
                Your Pro subscription payment is past due. Update your billing details to avoid
                interruption.
              </span>
            </div>
            <Link
              href="/dashboard/billing"
              className="font-semibold text-amber-950 underline underline-offset-2 hover:text-amber-800"
            >
              Manage billing
            </Link>
          </div>
        </div>
      )}
    </>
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

      <Suspense fallback={null}>
        <DemoSandboxBannerSlot />
      </Suspense>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
