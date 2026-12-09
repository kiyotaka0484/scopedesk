import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockAdminFrom = vi.fn();
const mockUpdateTag = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock("next/cache", () => ({
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers({ "user-agent": "Vitest" })),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}));

vi.mock("@/lib/demo/seed", () => ({
  resetDemoWorkspace: vi.fn(),
}));

vi.mock("@/lib/email/notifications", () => ({
  sendProposalToClientEmail: vi.fn(),
}));

const USER_ID = "11111111-1111-4111-8111-111111111111";
const PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const CO_EXISTING = "33333333-3333-4333-8333-333333333333";
const CO_CLIENT_REQ = "44444444-4444-4444-8444-444444444444";
const CO_NEW = "55555555-5555-4555-8555-555555555555";
const MILESTONE_ID = "66666666-6666-4666-8666-666666666666";

describe("Phase 12 change-order limits, declined revisions, and audit events", () => {
  const insertedAuditEvents: Record<string, unknown>[] = [];
  const insertedChangeOrders: Record<string, unknown>[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    insertedAuditEvents.length = 0;
    insertedChangeOrders.length = 0;
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID, email: "owner@studio.test" } } });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { agency_name: "Northstar Studio", full_name: "Alex Rivera" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "audit_events") {
        return {
          insert: (row: Record<string, unknown>) => {
            insertedAuditEvents.push(row);
            return {
              select: () => ({
                single: async () => ({
                  data: { id: "77777777-7777-4777-8777-777777777777", ...row },
                  error: null,
                }),
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected admin table: ${table}`);
    });
  });

  function setupMockWorkspace(options: {
    planTier: "free" | "pro";
    projectStatus?: "draft" | "sent" | "approved" | "completed";
    existingOrders?: Array<{ id: string; status: "pending" | "approved" | "rejected"; supersedes_id?: string | null }>;
    milestonePreviousStatus?: "pending" | "in_progress" | "paid";
  }) {
    const orders = options.existingOrders ?? [];
    const projStatus = options.projectStatus ?? "approved";

    mockFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        return {
          select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
            if (opts?.head) {
              return {
                eq: () => ({
                  neq: async () => ({ count: 1, error: null }),
                }),
              };
            }
            return {
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: PROJECT_ID,
                      status: projStatus,
                      title: "Brand Identity Refresh",
                      client_name: "Northwind Coffee Co.",
                      client_email: "maya@northwind.example",
                      total_amount: 12500,
                      currency: "USD",
                      public_slug: "brand-refresh-12345678",
                      scope_items: [],
                      milestones: [
                        {
                          id: MILESTONE_ID,
                          title: "Guidelines hand-off (30%)",
                          amount: 3750,
                          status: options.milestonePreviousStatus ?? "pending",
                        },
                      ],
                      change_orders: [],
                    },
                    error: null,
                  }),
                }),
              }),
            };
          },
          update: () => ({
            eq: () => ({
              eq: () => ({
                select: () => ({
                  maybeSingle: async () => ({
                    data: { id: PROJECT_ID, public_slug: "brand-refresh-12345678" },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }

      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  plan_tier: options.planTier,
                  agency_name: "Northstar Studio",
                  full_name: "Alex Rivera",
                  brand_color: "#4f46e5",
                },
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === "change_orders") {
        return {
          select: () => ({
            eq: async () => ({ data: orders, error: null }),
          }),
          insert: (payload: Record<string, unknown>) => {
            insertedChangeOrders.push(payload);
            return {
              select: () => ({
                single: async () => ({ data: { id: CO_NEW }, error: null }),
              }),
            };
          },
          update: () => {
            const chain = {
              eq: () => chain,
              select: () => ({
                maybeSingle: async () => ({
                  data: { id: CO_CLIENT_REQ, title: "Client extra request" },
                  error: null,
                }),
              }),
            };
            return chain;
          },
        };
      }

      if (table === "milestones") {
        return {
          update: (payload: { status: string }) => {
            const chain = {
              eq: () => chain,
              select: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: MILESTONE_ID,
                    title: "Guidelines hand-off (30%)",
                    amount: 3750,
                    status: payload.status,
                  },
                  error: null,
                }),
              }),
            };
            return chain;
          },
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    });
  }

  it("blocks quoting a 2nd client change request on a Free account when 1 non-rejected CO already exists", async () => {
    const { quoteChangeOrderAction } = await import("@/app/dashboard/actions");
    setupMockWorkspace({
      planTier: "free",
      existingOrders: [
        { id: CO_EXISTING, status: "pending" },
        { id: CO_CLIENT_REQ, status: "pending" },
      ],
    });

    const res = await quoteChangeOrderAction({
      projectId: PROJECT_ID,
      changeOrderId: CO_CLIENT_REQ,
      addedAmount: "900",
      addedDays: "3",
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe("PLAN_LIMIT_CHANGE_ORDERS");
  });

  it("allows quoting a client change request on Free when it is the only non-rejected CO on the project", async () => {
    const { quoteChangeOrderAction } = await import("@/app/dashboard/actions");
    setupMockWorkspace({
      planTier: "free",
      existingOrders: [
        { id: CO_EXISTING, status: "rejected" },
        { id: CO_CLIENT_REQ, status: "pending" },
      ],
    });

    const res = await quoteChangeOrderAction({
      projectId: PROJECT_ID,
      changeOrderId: CO_CLIENT_REQ,
      addedAmount: "900",
      addedDays: "3",
    });

    expect(res.ok).toBe(true);
    expect(insertedAuditEvents[0]?.event_type).toBe("change_quoted");
  });

  it("revises and re-sends a declined change order on Free without double-counting, linking supersedes_id and logging audit event", async () => {
    const { reviseChangeOrderAction } = await import("@/app/dashboard/actions");
    setupMockWorkspace({
      planTier: "free",
      existingOrders: [{ id: CO_EXISTING, status: "rejected", supersedes_id: null }],
    });

    const res = await reviseChangeOrderAction({
      projectId: PROJECT_ID,
      supersedesId: CO_EXISTING,
      title: "Packaging labels (revised scope)",
      description: "Reduced from 4 variants to 2 variants.",
      addedAmount: "1100",
      addedDays: "4",
    });

    expect(res).toEqual({ ok: true, id: CO_NEW });
    expect(insertedChangeOrders[0]).toMatchObject({
      project_id: PROJECT_ID,
      supersedes_id: CO_EXISTING,
      added_amount: 1100,
      added_days: 4,
      status: "pending",
      requested_by: "agency",
    });
    expect(insertedAuditEvents[0]).toMatchObject({
      project_id: PROJECT_ID,
      event_type: "change_quoted",
      metadata: expect.objectContaining({
        supersedes_id: CO_EXISTING,
        source: "revision_resend",
      }),
    });
  });

  it("blocks revising a declined change order that already has an active superseding revision", async () => {
    const { reviseChangeOrderAction } = await import("@/app/dashboard/actions");
    setupMockWorkspace({
      planTier: "pro",
      existingOrders: [
        { id: CO_EXISTING, status: "rejected", supersedes_id: null },
        { id: CO_NEW, status: "pending", supersedes_id: CO_EXISTING },
      ],
    });

    const res = await reviseChangeOrderAction({
      projectId: PROJECT_ID,
      supersedesId: CO_EXISTING,
      title: "Duplicate revision",
      description: "",
      addedAmount: "800",
      addedDays: "2",
    });

    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/already has an active revised quote/i);
  });

  it("logs milestone_paid, milestone_status_changed, and project_reopened audit events", async () => {
    const { updateMilestoneStatusAction, updateProjectStatusAction } = await import(
      "@/app/dashboard/actions"
    );

    setupMockWorkspace({
      planTier: "free",
      projectStatus: "approved",
      milestonePreviousStatus: "pending",
    });
    const paidRes = await updateMilestoneStatusAction({
      projectId: PROJECT_ID,
      milestoneId: MILESTONE_ID,
      status: "paid",
    });
    expect(paidRes.ok).toBe(true);
    expect(insertedAuditEvents[0]).toMatchObject({
      project_id: PROJECT_ID,
      event_type: "milestone_paid",
      metadata: expect.objectContaining({
        milestone_title: "Guidelines hand-off (30%)",
        amount: 3750,
        previous_status: "pending",
        status: "paid",
      }),
    });

    insertedAuditEvents.length = 0;
    const inProgRes = await updateMilestoneStatusAction({
      projectId: PROJECT_ID,
      milestoneId: MILESTONE_ID,
      status: "in_progress",
    });
    expect(inProgRes.ok).toBe(true);
    expect(insertedAuditEvents[0]?.event_type).toBe("milestone_status_changed");

    insertedAuditEvents.length = 0;
    setupMockWorkspace({ planTier: "free", projectStatus: "completed" });
    const reopenRes = await updateProjectStatusAction({
      projectId: PROJECT_ID,
      status: "approved",
    });
    expect(reopenRes.ok).toBe(true);
    expect(insertedAuditEvents[0]).toMatchObject({
      project_id: PROJECT_ID,
      event_type: "project_reopened",
    });
  });
});
