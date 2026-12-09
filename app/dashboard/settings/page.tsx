import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { SettingsForm } from "@/components/dashboard/settings-form";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Agency Settings",
};

async function SettingsContent() {
  if (!isSupabaseConfigured()) redirect("/login");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, agency_name, currency, brand_color, plan_tier")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Agency Settings</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Manage your studio identity, default proposal currency, and client portal accent color.
        </p>
      </div>

      <SettingsForm
        initial={{
          fullName: profile?.full_name ?? "",
          agencyName: profile?.agency_name ?? "",
          currency: profile?.currency ?? "USD",
          brandColor: profile?.brand_color ?? "#4f46e5",
          email: user.email ?? "",
          planTier: profile?.plan_tier ?? "free",
        }}
      />
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-7 w-44 animate-pulse rounded bg-zinc-200/70" />
        <div className="h-4 w-80 animate-pulse rounded bg-zinc-100" />
      </div>
      <div className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white" />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
