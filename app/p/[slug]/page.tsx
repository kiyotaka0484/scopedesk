import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";

import PortalLoading from "@/app/p/[slug]/loading";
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
  title: "Client Proposal and Approval Portal",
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
    // Service role needed: audit_events revokes INSERT from anon/authenticated; writes one daily viewed event for this slug-resolved project.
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

export default function PublicPortalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PortalContent params={params} />
    </Suspense>
  );
}
