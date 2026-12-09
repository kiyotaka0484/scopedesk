import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";

import NewProposalLoading from "@/app/dashboard/projects/new/loading";
import { ProposalForm } from "@/components/projects/proposal-form";
import { isSupabaseConfigured } from "@/lib/env";
import { canCreateActiveProject } from "@/lib/plans";
import { createClient, getCurrentProfile, getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "New Proposal",
};

async function NewProposalContent() {
  if (!isSupabaseConfigured()) redirect("/login");

  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  if (!user) redirect("/login");

  const [profile, { count: activeCount }] = await Promise.all([
    getCurrentProfile(),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .neq("status", "completed"),
  ]);

  const atProjectLimit = !canCreateActiveProject(profile?.plan_tier, activeCount ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950"
          >
            <ArrowLeft className="size-4" />
            Back to dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
            Create Client Proposal
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Define deliverables, lock boundaries with the Scope-Creep Shield, and schedule
            milestones.
          </p>
        </div>
      </div>

      <ProposalForm
        mode="create"
        defaultCurrency={profile?.currency ?? "USD"}
        atProjectLimit={atProjectLimit}
        isDemo={Boolean(profile?.is_demo)}
      />
    </div>
  );
}

export default function NewProposalPage() {
  return (
    <Suspense fallback={<NewProposalLoading />}>
      <NewProposalContent />
    </Suspense>
  );
}
