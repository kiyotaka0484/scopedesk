import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import ProjectDetailLoading from "@/app/dashboard/projects/[id]/loading";
import { ProjectDetailWorkspace } from "@/components/dashboard/project-detail-workspace";
import { isSupabaseConfigured } from "@/lib/env";
import { canCreateActiveProject } from "@/lib/plans";
import { createClient, getCurrentProfile, getCurrentUser } from "@/lib/supabase/server";
import { SUPPORTED_CURRENCIES, uuidSchema, type SupportedCurrency } from "@/lib/validations";

export const metadata: Metadata = {
  title: "Project Details",
};

async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) redirect("/login");

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  if (!user) redirect("/login");

  const [{ data: project, error }, profile, { count: activeCount }, { data: auditEvents }] =
    await Promise.all([
      supabase
        .from("projects")
        .select("*, scope_items(*), milestones(*), change_orders(*)")
        .eq("id", parsedId.data)
        .eq("user_id", user.id)
        .maybeSingle(),
      getCurrentProfile(),
      supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .neq("status", "completed"),
      supabase
        .from("audit_events")
        .select("*")
        .eq("project_id", parsedId.data)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  if (error || !project) notFound();
  const planTier = profile?.plan_tier ?? "free";
  const isDemo = Boolean(profile?.is_demo);
  const atProjectLimit = !canCreateActiveProject(planTier, activeCount ?? 0);

  const deliverables = [...project.scope_items]
    .filter((s) => s.type === "deliverable")
    .sort((a, b) => a.sort_order - b.sort_order);
  const outOfScope = [...project.scope_items]
    .filter((s) => s.type === "out_of_scope")
    .sort((a, b) => a.sort_order - b.sort_order);
  const milestones = [...project.milestones].sort((a, b) => a.sort_order - b.sort_order);
  const changeOrders = [...project.change_orders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  const editCurrency: SupportedCurrency = SUPPORTED_CURRENCIES.includes(
    project.currency as SupportedCurrency,
  )
    ? (project.currency as SupportedCurrency)
    : "USD";

  return (
    <ProjectDetailWorkspace
      project={project}
      deliverables={deliverables}
      outOfScope={outOfScope}
      milestones={milestones}
      changeOrders={changeOrders}
      auditEvents={auditEvents ?? []}
      planTier={planTier}
      isDemo={isDemo}
      atProjectLimit={atProjectLimit}
      editCurrency={editCurrency}
    />
  );
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ProjectDetailLoading />}>
      <ProjectDetail params={params} />
    </Suspense>
  );
}
