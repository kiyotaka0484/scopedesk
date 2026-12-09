import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import SettingsLoading from "@/app/dashboard/settings/loading";
import { ChangePasswordCard } from "@/components/dashboard/change-password-card";
import { SettingsForm } from "@/components/dashboard/settings-form";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentProfile, getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Agency Settings",
};

async function SettingsContent() {
  if (!isSupabaseConfigured()) redirect("/login");

  const [user, profile] = await Promise.all([getCurrentUser(), getCurrentProfile()]);
  if (!user) redirect("/login");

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

      <ChangePasswordCard isDemo={Boolean(profile?.is_demo)} />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsLoading />}>
      <SettingsContent />
    </Suspense>
  );
}
