import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import DashboardLoading from "@/app/dashboard/loading";
import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient, getCurrentProfile, getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Dashboard",
};

async function DashboardContent() {
  if (!isSupabaseConfigured()) redirect("/login");

  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  if (!user) redirect("/login");

  const [profile, { data: projects }] = await Promise.all([
    getCurrentProfile(),
    supabase
      .from("projects")
      .select("*, scope_items(*), milestones(*), change_orders(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  const list = projects ?? [];
  const defaultCurrency = profile?.currency ?? "USD";
  const planTier = profile?.plan_tier ?? "free";
  const isDemo = Boolean(profile?.is_demo);
  const agencyName = profile?.agency_name || profile?.full_name || "Your Workspace";

  return (
    <DashboardWorkspace
      projects={list}
      agencyName={agencyName}
      defaultCurrency={defaultCurrency}
      planTier={planTier}
      isDemo={isDemo}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}
