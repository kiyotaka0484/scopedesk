import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { ClientPortal } from "@/components/portal/client-portal";
import { recordDailyViewedEvent } from "@/lib/audit";
import { isSupabaseConfigured } from "@/lib/env";
import { clientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicSlugSchema } from "@/lib/validations";
import type { PublicProject } from "@/types/portal";

export const metadata: Metadata = {
  title: "Client Proposal & Approval Portal",
  robots: {
    index: false,
    follow: false,
  },
};

async function PortalContent({ params }: { params: Promise<{ slug: string }> }) {
  if (!isSupabaseConfigured()) notFound();

  const { slug } = await params;
  const parsed = publicSlugSchema.safeParse(slug);
  if (!parsed.success) notFound();

  const reqHeaders = await headers();
  const ip = clientIp(reqHeaders);
  const userAgent = reqHeaders.get("user-agent");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_project", {
    p_slug: parsed.data,
  });

  if (error || !data) notFound();

  const publicData = data as unknown as PublicProject;

  after(async () => {
    const admin = createAdminClient();
    if (!admin) return;
    await recordDailyViewedEvent(admin, {
      projectId: publicData.project.id,
      ip,
      userAgent,
    });
  });

  return (
    <div className="flex min-h-screen flex-col">
      <ClientPortal initialData={publicData} />
      <SiteFooter showAuthLinks={false} maxWidthClass="max-w-4xl" className="no-print" />
    </div>
  );
}

function PortalSkeleton() {
  return (
    <div className="min-h-screen bg-zinc-50/70">
      <div className="h-1.5 w-full bg-zinc-200" />
      <div className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="h-4 w-36 animate-pulse rounded bg-zinc-100" />
          <div className="h-5 w-24 animate-pulse rounded-full bg-zinc-100" />
        </div>
      </div>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="h-44 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        <div className="grid gap-6 md:grid-cols-2">
          <div className="h-64 animate-pulse rounded-xl border border-zinc-200 bg-white" />
          <div className="h-64 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        </div>
      </div>
    </div>
  );
}

export default function PublicPortalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<PortalSkeleton />}>
      <PortalContent params={params} />
    </Suspense>
  );
}
