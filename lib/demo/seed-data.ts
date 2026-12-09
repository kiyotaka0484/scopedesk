import {
  buildCanonicalChangeOrderSnapshot,
  buildCanonicalScopeSnapshot,
  computeSha256Hex,
} from "@/lib/audit-helpers";
import type { AuditEventType, Json, TablesInsert } from "@/types/database";

/**
 * Pure fixture definitions and normalized row builders for the demo sandbox.
 *
 * PostgREST bulk inserts require homogeneous object keys across every row in an
 * array; omitted keys are filled with NULL instead of SQL column defaults. The
 * builders below guarantee every row includes every column with explicit values.
 */

const DAY = 24 * 60 * 60 * 1000;

export type SeedScope = Omit<TablesInsert<"scope_items">, "project_id" | "sort_order">;
export type SeedMilestone = Omit<TablesInsert<"milestones">, "project_id" | "sort_order">;
export type SeedChangeOrder = Omit<TablesInsert<"change_orders">, "project_id">;

export type SeedProject = {
  project: Omit<TablesInsert<"projects">, "user_id" | "public_slug">;
  scope: SeedScope[];
  milestones: SeedMilestone[];
  changeOrders: SeedChangeOrder[];
};

export function buildDemoProjects(nowMs = Date.now()): SeedProject[] {
  const isoDaysAgo = (days: number) => new Date(nowMs - days * DAY).toISOString();
  const dateFromNow = (days: number) => new Date(nowMs + days * DAY).toISOString().slice(0, 10);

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
        {
          type: "deliverable",
          title: "Brand discovery workshop",
          description:
            "Half-day remote workshop with founders to define positioning, audience and personality.",
          is_completed: true,
        },
        {
          type: "deliverable",
          title: "Logo suite",
          description:
            "Primary logo, secondary lockup and standalone mark in full-color, mono and reversed versions.",
          is_completed: true,
        },
        {
          type: "deliverable",
          title: "Color & typography system",
          description:
            "Core and accent palette with accessible pairings, plus licensed type hierarchy.",
          is_completed: false,
        },
        {
          type: "deliverable",
          title: "Brand guidelines (40 pages)",
          description:
            "Usage rules, spacing, do's and don'ts, delivered as PDF and editable Figma file.",
          is_completed: false,
        },
        {
          type: "deliverable",
          title: "Social media template kit",
          description: "12 editable Canva templates for Instagram posts and stories.",
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Packaging and label design",
          description: "Bag, cup and label artwork is quoted separately via change order.",
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Website design or development",
          description: null,
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Photography and video production",
          description: null,
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Print production and vendor management",
          description: null,
          is_completed: false,
        },
      ],
      milestones: [
        { title: "Kickoff deposit (40%)", amount: 5000, due_date: dateFromNow(-14), status: "paid" },
        {
          title: "Identity system delivery (30%)",
          amount: 3750,
          due_date: dateFromNow(6),
          status: "in_progress",
        },
        {
          title: "Guidelines hand-off (30%)",
          amount: 3750,
          due_date: dateFromNow(20),
          status: "pending",
        },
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
          requester_name: null,
          approved_by_name: null,
          approved_at: null,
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
        {
          type: "deliverable",
          title: "UX audit & sitemap",
          description:
            "Analytics review, heuristic audit and a proposed information architecture.",
          is_completed: false,
        },
        {
          type: "deliverable",
          title: "Wireframes for 8 key templates",
          description:
            "Home, service, practitioner, location, booking, blog index, article and contact.",
          is_completed: false,
        },
        {
          type: "deliverable",
          title: "High-fidelity UI design",
          description: "Desktop and mobile designs with a reusable component library in Figma.",
          is_completed: false,
        },
        {
          type: "deliverable",
          title: "Next.js build with headless CMS",
          description: "Responsive, WCAG 2.2 AA build with editable content blocks.",
          is_completed: false,
        },
        {
          type: "deliverable",
          title: "On-page SEO & analytics setup",
          description: "Metadata, schema markup, redirects map and GA4 conversion tracking.",
          is_completed: false,
        },
        {
          type: "deliverable",
          title: "30 days of post-launch support",
          description: "Bug fixes and minor content tweaks for 30 days after go-live.",
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Copywriting and content migration beyond 20 pages",
          description: null,
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Patient portal or EHR integration",
          description: null,
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Paid ads management",
          description: null,
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Ongoing maintenance after the 30-day support window",
          description: null,
          is_completed: false,
        },
      ],
      milestones: [
        { title: "Project deposit (30%)", amount: 5520, due_date: dateFromNow(4), status: "pending" },
        {
          title: "Design sign-off (40%)",
          amount: 7360,
          due_date: dateFromNow(32),
          status: "pending",
        },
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
        {
          type: "deliverable",
          title: "Stakeholder & driver interviews",
          description: "8 interviews across operations, dispatch and drivers.",
          is_completed: true,
        },
        {
          type: "deliverable",
          title: "User journey maps",
          description: "Current-state and future-state journeys for drivers and dispatchers.",
          is_completed: true,
        },
        {
          type: "deliverable",
          title: "Clickable Figma prototype",
          description: "Core flows: shift start, route view, proof of delivery and issues.",
          is_completed: true,
        },
        {
          type: "deliverable",
          title: "Technical architecture recommendation",
          description: "Stack options, offline strategy and integration notes.",
          is_completed: true,
        },
        {
          type: "deliverable",
          title: "MVP roadmap & estimate",
          description: "Prioritised backlog with phased budget and timeline.",
          is_completed: true,
        },
        {
          type: "out_of_scope",
          title: "Production app development",
          description: null,
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "App Store / Google Play submission",
          description: null,
          is_completed: false,
        },
        {
          type: "out_of_scope",
          title: "Backend infrastructure and DevOps",
          description: null,
          is_completed: false,
        },
      ],
      milestones: [
        { title: "Sprint deposit (50%)", amount: 4800, due_date: dateFromNow(-47), status: "paid" },
        { title: "Final readout (50%)", amount: 4800, due_date: dateFromNow(-26), status: "paid" },
        {
          title: "Change order: Additional usability testing round",
          amount: 1200,
          due_date: dateFromNow(-20),
          status: "paid",
        },
      ],
      changeOrders: [
        {
          title: "Additional usability testing round",
          description:
            "A second round of moderated testing with 5 drivers on the revised prototype.",
          added_amount: 1200,
          added_days: 4,
          status: "approved",
          requested_by: "agency",
          requester_name: null,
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
          requester_name: null,
          approved_by_name: "Daniel Okafor",
          approved_at: isoDaysAgo(33),
          created_at: isoDaysAgo(34),
        },
      ],
    },
  ];
}

export type SeedProjectInsertRow = {
  id: string;
  user_id: string;
  public_slug: string;
  title: string;
  client_name: string;
  client_email: string | null;
  summary: string | null;
  status: "draft" | "sent" | "approved" | "completed";
  total_amount: number;
  currency: string;
  approved_by_name: string | null;
  approved_at: string | null;
  locked_at: string | null;
  signed_document_hash: string | null;
  created_at: string;
};

export type SeedAuditEventInsertRow = {
  id: string;
  project_id: string;
  event_type: AuditEventType;
  actor_name: string | null;
  ip_hash: string | null;
  user_agent: string | null;
  document_hash: string | null;
  metadata: Json;
  created_at: string;
};

function shiftIso(iso: string, offsetMs: number): string {
  const ms = new Date(iso).getTime();
  return new Date((Number.isFinite(ms) ? ms : Date.now()) + offsetMs).toISOString();
}

const HOUR = 60 * 60 * 1000;

/**
 * Normalizes every project row to the exact same key set so a single bulk
 * PostgREST insert into `projects` never pads omitted columns with NULL.
 *
 * For signed seeded projects (`approved` / `completed`), computes a real
 * SHA-256 `signed_document_hash` via `buildCanonicalScopeSnapshot` +
 * `computeSha256Hex` and emits matching `audit_events` (`sent`, `viewed`,
 * `approved`, plus change-order & completion events) so the Signature
 * Certificate and Activity Timeline are always authentic and populated.
 */
export function buildProjectInsertRows(
  userId: string,
  specs: SeedProject[],
  generateSlug: (title: string) => string,
  generateId: () => string,
  fallbackCreatedAt = new Date().toISOString(),
): {
  projectRows: SeedProjectInsertRow[];
  scopeRows: ReturnType<typeof buildScopeInsertRows>;
  milestoneRows: ReturnType<typeof buildMilestoneInsertRows>;
  changeOrderRows: ReturnType<typeof buildChangeOrderInsertRows>;
  auditEventRows: SeedAuditEventInsertRow[];
} {
  const projectRows: SeedProjectInsertRow[] = [];
  const scopeRows: ReturnType<typeof buildScopeInsertRows> = [];
  const milestoneRows: ReturnType<typeof buildMilestoneInsertRows> = [];
  const changeOrderRows: ReturnType<typeof buildChangeOrderInsertRows> = [];
  const auditEventRows: SeedAuditEventInsertRow[] = [];

  const demoAgencyName = "Northstar Studio";

  for (const spec of specs) {
    const id = generateId();
    const p = spec.project;
    const status = p.status ?? "draft";
    const currency = p.currency ?? "USD";
    const totalAmount = p.total_amount ?? 0;
    const createdAt = p.created_at ?? fallbackCreatedAt;

    const projScopeRows = buildScopeInsertRows(id, spec.scope);
    const projMilestoneRows = buildMilestoneInsertRows(id, spec.milestones);
    const projChangeOrderRows = buildChangeOrderInsertRows(
      id,
      spec.changeOrders,
      fallbackCreatedAt,
      generateId,
    );

    const isSigned = status === "approved" || status === "completed";
    let signedDocumentHash: string | null = p.signed_document_hash ?? null;

    if (isSigned && !signedDocumentHash) {
      // Exclude post-approval change-order milestones when computing the
      // canonical hash of the originally signed base proposal terms.
      const baseMilestones = projMilestoneRows.filter(
        (m) => !m.title.startsWith("Change order:"),
      );
      const canonical = buildCanonicalScopeSnapshot({
        title: p.title,
        summary: p.summary ?? null,
        totalAmount,
        currency,
        scopeItems: projScopeRows,
        milestones: baseMilestones,
      });
      signedDocumentHash = computeSha256Hex(canonical);
    }

    projectRows.push({
      id,
      user_id: userId,
      public_slug: generateSlug(p.title),
      title: p.title,
      client_name: p.client_name,
      client_email: p.client_email ?? null,
      summary: p.summary ?? null,
      status,
      total_amount: totalAmount,
      currency,
      approved_by_name: p.approved_by_name ?? null,
      approved_at: p.approved_at ?? null,
      locked_at: p.locked_at ?? null,
      signed_document_hash: signedDocumentHash,
      created_at: createdAt,
    });

    scopeRows.push(...projScopeRows);
    milestoneRows.push(...projMilestoneRows);
    changeOrderRows.push(...projChangeOrderRows);

    // Emit consistent audit_events for every sent/approved/completed seeded project.
    if (status !== "draft") {
      const sentAt = shiftIso(createdAt, 2 * HOUR);
      const viewedAt =
        p.approved_at && new Date(p.approved_at).getTime() > new Date(sentAt).getTime() + 4 * HOUR
          ? shiftIso(p.approved_at, -3 * HOUR)
          : shiftIso(sentAt, 6 * HOUR);

      auditEventRows.push(
        {
          id: generateId(),
          project_id: id,
          event_type: "sent",
          actor_name: demoAgencyName,
          ip_hash: null,
          user_agent: "ScopeDesk Demo Seed",
          document_hash: null,
          metadata: {
            client_name: p.client_name,
            total_amount: totalAmount,
            currency,
          },
          created_at: sentAt,
        },
        {
          id: generateId(),
          project_id: id,
          event_type: "viewed",
          actor_name: p.approved_by_name ?? p.client_name,
          ip_hash: null,
          user_agent: "ScopeDesk Demo Seed",
          document_hash: null,
          metadata: {
            day: viewedAt.slice(0, 10),
          },
          created_at: viewedAt,
        },
      );

      if (isSigned && signedDocumentHash) {
        auditEventRows.push({
          id: generateId(),
          project_id: id,
          event_type: "approved",
          actor_name: p.approved_by_name ?? p.client_name,
          ip_hash: null,
          user_agent: "ScopeDesk Demo Seed",
          document_hash: signedDocumentHash,
          metadata: {
            total_amount: totalAmount,
            currency,
          },
          created_at: p.approved_at ?? shiftIso(viewedAt, 3 * HOUR),
        });
      }

      for (const co of projChangeOrderRows) {
        auditEventRows.push({
          id: generateId(),
          project_id: id,
          event_type: "change_quoted",
          actor_name: demoAgencyName,
          ip_hash: null,
          user_agent: "ScopeDesk Demo Seed",
          document_hash: null,
          metadata: {
            change_order_id: co.id,
            title: co.title,
            added_amount: co.added_amount,
            added_days: co.added_days,
            currency,
            source: "agency_new",
          },
          created_at: co.created_at,
        });

        if (co.status === "approved" || co.status === "rejected") {
          const coHash = computeSha256Hex(
            buildCanonicalChangeOrderSnapshot({
              orderId: co.id,
              projectId: id,
              title: co.title,
              description: co.description,
              addedAmount: co.added_amount,
              addedDays: co.added_days,
            }),
          );
          auditEventRows.push({
            id: generateId(),
            project_id: id,
            event_type: co.status === "approved" ? "change_approved" : "change_rejected",
            actor_name: co.approved_by_name ?? p.approved_by_name ?? p.client_name,
            ip_hash: null,
            user_agent: "ScopeDesk Demo Seed",
            document_hash: coHash,
            metadata: {
              change_order_id: co.id,
              title: co.title,
              added_amount: co.added_amount,
              added_days: co.added_days,
              currency,
            },
            created_at: co.approved_at ?? shiftIso(co.created_at, 12 * HOUR),
          });
        }
      }

      if (status === "completed") {
        const deliverables = projScopeRows.filter((s) => s.type === "deliverable");
        const deliverablesDone = deliverables.filter((s) => s.is_completed).length;
        const paidTotal = projMilestoneRows
          .filter((m) => m.status === "paid")
          .reduce((sum, m) => sum + Number(m.amount), 0);
        const approvedExtras = projChangeOrderRows
          .filter((c) => c.status === "approved")
          .reduce((sum, c) => sum + Number(c.added_amount), 0);
        const latestEventMs = Math.max(
          new Date(p.approved_at ?? createdAt).getTime(),
          ...projChangeOrderRows.map((c) => new Date(c.approved_at ?? c.created_at).getTime()),
        );

        auditEventRows.push({
          id: generateId(),
          project_id: id,
          event_type: "completed",
          actor_name: demoAgencyName,
          ip_hash: null,
          user_agent: "ScopeDesk Demo Seed",
          document_hash: null,
          metadata: {
            deliverables_done: deliverablesDone,
            deliverables_total: deliverables.length,
            paid_amount: paidTotal,
            contract_total: totalAmount + approvedExtras,
            completed_with_override: false,
          },
          created_at: new Date(latestEventMs + 10 * DAY).toISOString(),
        });
      }
    }
  }

  return { projectRows, scopeRows, milestoneRows, changeOrderRows, auditEventRows };
}

export function buildScopeInsertRows(projectId: string, items: SeedScope[]) {
  return items.map((item, index) => {
    const type = item.type ?? "deliverable";
    return {
      project_id: projectId,
      title: item.title,
      description: item.description ?? null,
      type,
      is_completed: type === "out_of_scope" ? false : Boolean(item.is_completed),
      sort_order: index,
    };
  });
}

export function buildMilestoneInsertRows(projectId: string, milestones: SeedMilestone[]) {
  return milestones.map((m, index) => ({
    project_id: projectId,
    title: m.title,
    amount: m.amount ?? 0,
    due_date: m.due_date ?? null,
    status: m.status ?? "pending",
    sort_order: index,
  }));
}

export function buildChangeOrderInsertRows(
  projectId: string,
  changeOrders: SeedChangeOrder[],
  fallbackCreatedAt = new Date().toISOString(),
  generateId?: () => string,
) {
  return changeOrders.map((co, idx) => ({
    id: co.id ?? (generateId ? generateId() : `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`),
    project_id: projectId,
    supersedes_id: co.supersedes_id ?? null,
    title: co.title,
    description: co.description ?? null,
    added_amount: co.added_amount ?? 0,
    added_days: co.added_days ?? 0,
    status: co.status ?? "pending",
    requested_by: co.requested_by ?? "agency",
    requester_name: co.requester_name ?? null,
    approved_by_name: co.approved_by_name ?? null,
    approved_at: co.approved_at ?? null,
    created_at: co.created_at ?? fallbackCreatedAt,
  }));
}

/**
 * Runtime & test invariant guaranteeing no seeded approved/completed project
 * can ever be inserted with missing signature metadata, a mismatched/null
 * SHA-256 document hash, or missing sent/viewed/approved audit events.
 */
export function assertValidSeedWorkspace(
  batched: ReturnType<typeof buildProjectInsertRows>,
): void {
  const sha256Pattern = /^[a-f0-9]{64}$/;

  for (const proj of batched.projectRows) {
    if (proj.status !== "approved" && proj.status !== "completed") continue;

    if (!proj.approved_by_name || !proj.approved_at || !proj.locked_at) {
      throw new Error(
        `Seed invariant violated: signed project "${proj.title}" is missing approval metadata.`,
      );
    }

    if (!proj.signed_document_hash || !sha256Pattern.test(proj.signed_document_hash)) {
      throw new Error(
        `Seed invariant violated: signed project "${proj.title}" has missing or invalid signed_document_hash.`,
      );
    }

    const projScope = batched.scopeRows.filter((s) => s.project_id === proj.id);
    const projBaseMilestones = batched.milestoneRows.filter(
      (m) => m.project_id === proj.id && !m.title.startsWith("Change order:"),
    );
    const expectedHash = computeSha256Hex(
      buildCanonicalScopeSnapshot({
        title: proj.title,
        summary: proj.summary,
        totalAmount: proj.total_amount,
        currency: proj.currency,
        scopeItems: projScope,
        milestones: projBaseMilestones,
      }),
    );

    if (proj.signed_document_hash !== expectedHash) {
      throw new Error(
        `Seed invariant violated: signed_document_hash mismatch for "${proj.title}".`,
      );
    }

    const events = batched.auditEventRows.filter((e) => e.project_id === proj.id);
    if (events.length === 0) {
      throw new Error(
        `Seed invariant violated: signed project "${proj.title}" has zero audit_events.`,
      );
    }

    const types = new Set(events.map((e) => e.event_type));
    for (const requiredType of ["sent", "viewed", "approved"] as const) {
      if (!types.has(requiredType)) {
        throw new Error(
          `Seed invariant violated: signed project "${proj.title}" is missing "${requiredType}" audit event.`,
        );
      }
    }

    const approvedEvent = events.find((e) => e.event_type === "approved");
    if (!approvedEvent || approvedEvent.document_hash !== proj.signed_document_hash) {
      throw new Error(
        `Seed invariant violated: approved audit event hash does not match project hash for "${proj.title}".`,
      );
    }
  }
}
