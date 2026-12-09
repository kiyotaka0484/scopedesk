import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";
import { generatePublicSlug } from "@/lib/projects";
import type { TablesInsert } from "@/types/database";

/**
 * Realistic sample workspace for the one-click demo account:
 *  1. An approved & locked brand project with progress and a PENDING change order
 *  2. A website proposal awaiting the client's signature (try signing it!)
 *  3. A completed discovery sprint with an approved and a rejected change order
 */

const DAY = 24 * 60 * 60 * 1000;
const isoDaysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const dateFromNow = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

type SeedScope = Omit<TablesInsert<"scope_items">, "project_id" | "sort_order">;
type SeedMilestone = Omit<TablesInsert<"milestones">, "project_id" | "sort_order">;
type SeedChangeOrder = Omit<TablesInsert<"change_orders">, "project_id">;
type SeedProject = {
  project: Omit<TablesInsert<"projects">, "user_id" | "public_slug">;
  scope: SeedScope[];
  milestones: SeedMilestone[];
  changeOrders: SeedChangeOrder[];
};

function demoProjects(): SeedProject[] {
  return [
    {
      project: {
        title: "Brand Identity Refresh",
        client_name: "Northwind Coffee Co.",
        client_email: "maya.chen@northwind.example",
        summary:
          "A complete refresh of Northwind's visual identity ahead of their third café opening — a modern logo suite, a flexible color and type system, and guidelines the in-house team can run with.",
        status: "approved",
        total_amount: 12500,
        currency: "USD",
        approved_by_name: "Maya Chen",
        approved_at: isoDaysAgo(9),
        locked_at: isoDaysAgo(9),
        created_at: isoDaysAgo(16),
      },
      scope: [
        { type: "deliverable", title: "Brand discovery workshop", description: "Half-day remote workshop with founders to define positioning, audience and personality.", is_completed: true },
        { type: "deliverable", title: "Logo suite", description: "Primary logo, secondary lockup and standalone mark in full-color, mono and reversed versions.", is_completed: true },
        { type: "deliverable", title: "Color & typography system", description: "Core and accent palette with accessible pairings, plus licensed type hierarchy.", is_completed: false },
        { type: "deliverable", title: "Brand guidelines (40 pages)", description: "Usage rules, spacing, do's and don'ts, delivered as PDF and editable Figma file.", is_completed: false },
        { type: "deliverable", title: "Social media template kit", description: "12 editable Canva templates for Instagram posts and stories.", is_completed: false },
        { type: "out_of_scope", title: "Packaging and label design", description: "Bag, cup and label artwork is quoted separately via change order." },
        { type: "out_of_scope", title: "Website design or development" },
        { type: "out_of_scope", title: "Photography and video production" },
        { type: "out_of_scope", title: "Print production and vendor management" },
      ],
      milestones: [
        { title: "Kickoff deposit (40%)", amount: 5000, due_date: dateFromNow(-14), status: "paid" },
        { title: "Identity system delivery (30%)", amount: 3750, due_date: dateFromNow(6), status: "in_progress" },
        { title: "Guidelines hand-off (30%)", amount: 3750, due_date: dateFromNow(20), status: "pending" },
      ],
      changeOrders: [
        {
          title: "Seasonal packaging label set",
          description:
            "Design 4 seasonal label variants for retail coffee bags (12oz and 2lb), including print-ready dielines. Not part of the signed identity scope.",
          added_amount: 1850,
          added_days: 6,
          status: "pending",
          requested_by: "agency",
          created_at: isoDaysAgo(1),
        },
      ],
    },
    {
      project: {
        title: "Marketing Website Redesign",
        client_name: "Lumen Health Clinic",
        client_email: "ops@lumenhealth.example",
        summary:
          "Redesign and rebuild lumenhealth.com to increase appointment bookings: a faster, accessible site with clearer service pages and a CMS the clinic staff can update without a developer.",
        status: "sent",
        total_amount: 18400,
        currency: "USD",
        created_at: isoDaysAgo(3),
      },
      scope: [
        { type: "deliverable", title: "UX audit & sitemap", description: "Analytics review, heuristic audit and a proposed information architecture." },
        { type: "deliverable", title: "Wireframes for 8 key templates", description: "Home, service, practitioner, location, booking, blog index, article and contact." },
        { type: "deliverable", title: "High-fidelity UI design", description: "Desktop and mobile designs with a reusable component library in Figma." },
        { type: "deliverable", title: "Next.js build with headless CMS", description: "Responsive, WCAG 2.2 AA build with editable content blocks." },
        { type: "deliverable", title: "On-page SEO & analytics setup", description: "Metadata, schema markup, redirects map and GA4 conversion tracking." },
        { type: "deliverable", title: "30 days of post-launch support", description: "Bug fixes and minor content tweaks for 30 days after go-live." },
        { type: "out_of_scope", title: "Copywriting and content migration beyond 20 pages" },
        { type: "out_of_scope", title: "Patient portal or EHR integration" },
        { type: "out_of_scope", title: "Paid ads management" },
        { type: "out_of_scope", title: "Ongoing maintenance after the 30-day support window" },
      ],
      milestones: [
        { title: "Project deposit (30%)", amount: 5520, due_date: dateFromNow(4), status: "pending" },
        { title: "Design sign-off (40%)", amount: 7360, due_date: dateFromNow(32), status: "pending" },
        { title: "Launch (30%)", amount: 5520, due_date: dateFromNow(60), status: "pending" },
      ],
      changeOrders: [],
    },
    {
      project: {
        title: "Mobile App MVP Discovery Sprint",
        client_name: "Fieldcraft Logistics",
        client_email: "daniel.okafor@fieldcraft.example",
        summary:
          "A three-week discovery sprint to validate a driver-facing mobile app: research, a clickable prototype and a costed MVP roadmap ready for investor conversations.",
        status: "completed",
        total_amount: 9600,
        currency: "USD",
        approved_by_name: "Daniel Okafor",
        approved_at: isoDaysAgo(48),
        locked_at: isoDaysAgo(48),
        created_at: isoDaysAgo(52),
      },
      scope: [
        { type: "deliverable", title: "Stakeholder & driver interviews", description: "8 interviews across operations, dispatch and drivers.", is_completed: true },
        { type: "deliverable", title: "User journey maps", description: "Current-state and future-state journeys for drivers and dispatchers.", is_completed: true },
        { type: "deliverable", title: "Clickable Figma prototype", description: "Core flows: shift start, route view, proof of delivery and issues.", is_completed: true },
        { type: "deliverable", title: "Technical architecture recommendation", description: "Stack options, offline strategy and integration notes.", is_completed: true },
        { type: "deliverable", title: "MVP roadmap & estimate", description: "Prioritised backlog with phased budget and timeline.", is_completed: true },
        { type: "out_of_scope", title: "Production app development" },
        { type: "out_of_scope", title: "App Store / Google Play submission" },
        { type: "out_of_scope", title: "Backend infrastructure and DevOps" },
      ],
      milestones: [
        { title: "Sprint deposit (50%)", amount: 4800, due_date: dateFromNow(-47), status: "paid" },
        { title: "Final readout (50%)", amount: 4800, due_date: dateFromNow(-26), status: "paid" },
      ],
      changeOrders: [
        {
          title: "Additional usability testing round",
          description: "A second round of moderated testing with 5 drivers on the revised prototype.",
          added_amount: 1200,
          added_days: 4,
          status: "approved",
          requested_by: "agency",
          approved_by_name: "Daniel Okafor",
          approved_at: isoDaysAgo(35),
          created_at: isoDaysAgo(37),
        },
        {
          title: "Competitor teardown report",
          description: "Feature-by-feature teardown of three competing driver apps.",
          added_amount: 900,
          added_days: 3,
          status: "rejected",
          requested_by: "agency",
          approved_by_name: "Daniel Okafor",
          approved_at: isoDaysAgo(33),
          created_at: isoDaysAgo(34),
        },
      ],
    },
  ];
}

/** Inserts the sample workspace for `userId`. Uses the service-role client. */
export async function seedDemoWorkspace(admin: AdminClient, userId: string) {
  const { error: profileError } = await admin
    .from("profiles")
    .update({
      full_name: "Alex Rivera",
      agency_name: "Northstar Studio",
      brand_color: "#4f46e5",
      currency: "USD",
    })
    .eq("id", userId);
  if (profileError) throw new Error(`Demo profile update failed: ${profileError.message}`);

  for (const spec of demoProjects()) {
    const { data: project, error } = await admin
      .from("projects")
      .insert({
        ...spec.project,
        user_id: userId,
        public_slug: generatePublicSlug(spec.project.title),
      })
      .select("id")
      .single();
    if (error || !project) throw new Error(`Demo project insert failed: ${error?.message}`);

    const children = await Promise.all([
      admin.from("scope_items").insert(
        spec.scope.map((item, index) => ({ ...item, project_id: project.id, sort_order: index })),
      ),
      admin.from("milestones").insert(
        spec.milestones.map((m, index) => ({ ...m, project_id: project.id, sort_order: index })),
      ),
      spec.changeOrders.length
        ? admin
            .from("change_orders")
            .insert(spec.changeOrders.map((co) => ({ ...co, project_id: project.id })))
        : Promise.resolve({ error: null }),
    ]);

    const failed = children.find((r) => r.error);
    if (failed?.error) throw new Error(`Demo seed failed: ${failed.error.message}`);
  }
}

/** Seeds only when the demo user has no projects yet. */
export async function ensureDemoWorkspace(admin: AdminClient, userId: string) {
  const { count, error } = await admin
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (error) throw new Error(`Could not inspect demo workspace: ${error.message}`);
  if ((count ?? 0) === 0) await seedDemoWorkspace(admin, userId);
}

/** Wipes and re-seeds the demo workspace (projects cascade to children). */
export async function resetDemoWorkspace(admin: AdminClient, userId: string) {
  const { error } = await admin.from("projects").delete().eq("user_id", userId);
  if (error) throw new Error(`Could not reset demo workspace: ${error.message}`);
  await seedDemoWorkspace(admin, userId);
}
