import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockAdminFrom = vi.fn();
const mockAdminRpc = vi.fn();
const mockDeleteUser = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: vi.fn(),
  };
});

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
    rpc: mockAdminRpc,
    auth: {
      admin: {
        deleteUser: mockDeleteUser,
      },
    },
  })),
}));

vi.mock("@/lib/rate-limit", () => ({
  clientIp: vi.fn(() => "203.0.113.10"),
  rateLimit: vi.fn(async () => ({ allowed: true, remaining: 10, retryAfterSeconds: 0 })),
}));

vi.mock("@/lib/audit", () => ({
  recordAuditEvent: vi.fn(async () => null),
}));

vi.mock("@/lib/email/notifications", () => ({
  notifyAgencyOwner: vi.fn(async () => {}),
}));

const PROJECT_A_ID = "11111111-1111-4111-8111-111111111111";
const PROJECT_B_ID = "22222222-2222-4222-8222-222222222222";
const ORDER_ON_B_ID = "33333333-3333-4333-8333-333333333333";
const VALID_SLUG = "brand-refresh-0123456789abcdefghijklmno";

describe("portal relationship checks and demo cleanup scoping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a mismatched orderId on POST /api/portal/[slug]/change-orders/[orderId]/decision without invoking RPC", async () => {
    const orderEqFilters: Array<[string, unknown]> = [];

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        const chain = {
          select: () => chain,
          eq: () => chain,
          maybeSingle: async () => ({
            data: {
              id: PROJECT_A_ID,
              public_slug: VALID_SLUG,
              status: "approved",
              currency: "USD",
            },
            error: null,
          }),
        };
        return chain;
      }

      if (table === "change_orders") {
        const chain = {
          select: () => chain,
          eq: (col: string, val: unknown) => {
            orderEqFilters.push([col, val]);
            return chain;
          },
          // Simulate defensive case where a row belongs to a different project_id
          maybeSingle: async () => ({
            data: {
              id: ORDER_ON_B_ID,
              project_id: PROJECT_B_ID,
              title: "Other project's change order",
              description: null,
              added_amount: 900,
              added_days: 2,
              status: "pending",
              requested_by: "agency",
            },
            error: null,
          }),
        };
        return chain;
      }

      throw new Error(`Unexpected admin table: ${table}`);
    });

    const { POST } = await import(
      "@/app/api/portal/[slug]/change-orders/[orderId]/decision/route"
    );
    const req = new NextRequest(
      `https://scopedesk.test/api/portal/${VALID_SLUG}/change-orders/${ORDER_ON_B_ID}/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approved", signerName: "Maya Chen" }),
      },
    );

    const res = await POST(req, {
      params: Promise.resolve({ slug: VALID_SLUG, orderId: ORDER_ON_B_ID }),
    });
    const json = (await res.json()) as { ok: boolean; error?: string };

    expect(res.status).toBe(404);
    expect(json.ok).toBe(false);
    expect(orderEqFilters).toContainEqual(["id", ORDER_ON_B_ID]);
    expect(orderEqFilters).toContainEqual(["project_id", PROJECT_A_ID]);
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("rejects mismatched slug lookup on POST /api/portal/[slug]/approve before any update", async () => {
    const updateSpy = vi.fn();

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        const chain = {
          select: () => chain,
          eq: () => chain,
          update: () => {
            updateSpy();
            return chain;
          },
          maybeSingle: async () => ({
            data: {
              id: PROJECT_A_ID,
              public_slug: "different-slug-0000000000000000000000000",
              title: "Mismatch",
              summary: null,
              total_amount: 5000,
              currency: "USD",
              status: "sent",
              locked_at: null,
            },
            error: null,
          }),
        };
        return chain;
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const { POST } = await import("@/app/api/portal/[slug]/approve/route");
    const req = new NextRequest(`https://scopedesk.test/api/portal/${VALID_SLUG}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signerName: "Maya Chen", agreed: true }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: VALID_SLUG }) });
    expect(res.status).toBe(404);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("restricts cleanupExpiredDemoUsers strictly to is_demo = true and created_at < cutoff (DEMO_TTL_MS)", async () => {
    const queryFilters: Array<{ op: string; col: string; val: unknown }> = [];
    const fallbackDeleteFilters: Array<{ col: string; val: unknown }> = [];

    const expiredDemoId = "44444444-4444-4444-8444-444444444444";
    const orphanedDemoId = "55555555-5555-4555-8555-555555555555";

    const fakeAdmin = {
      from: (table: string) => {
        expect(table).toBe("profiles");
        return {
          select: () => {
            const chain = {
              eq: (col: string, val: unknown) => {
                queryFilters.push({ op: "eq", col, val });
                return chain;
              },
              lt: (col: string, val: unknown) => {
                queryFilters.push({ op: "lt", col, val });
                return chain;
              },
              order: () => chain,
              limit: async () => ({
                data: [{ id: expiredDemoId }, { id: orphanedDemoId }],
                error: null,
              }),
            };
            return chain;
          },
          delete: () => {
            const chain = {
              eq: (col: string, val: unknown) => {
                fallbackDeleteFilters.push({ col, val });
                if (fallbackDeleteFilters.length % 2 === 0) {
                  return Promise.resolve({ error: null });
                }
                return chain;
              },
            };
            return chain;
          },
        };
      },
      auth: {
        admin: {
          deleteUser: vi.fn(async (id: string) => {
            if (id === orphanedDemoId) {
              return { error: { status: 404, message: "User not found" } };
            }
            return { error: null };
          }),
        },
      },
    };

    const { cleanupExpiredDemoUsers, DEMO_TTL_MS } = await import("@/lib/demo/session");
    const beforeMs = Date.now();
    const res = await cleanupExpiredDemoUsers(fakeAdmin as never);
    const afterMs = Date.now();

    expect(res.scanned).toBe(2);
    expect(res.deleted).toBe(2);
    expect(res.failed).toBe(0);

    // Must filter by is_demo = true AND created_at < cutoff (approx now - DEMO_TTL_MS)
    expect(queryFilters).toContainEqual({ op: "eq", col: "is_demo", val: true });
    const ltFilter = queryFilters.find((f) => f.op === "lt" && f.col === "created_at");
    expect(ltFilter).toBeDefined();
    const cutoffMs = Date.parse(String(ltFilter!.val));
    expect(cutoffMs).toBeGreaterThanOrEqual(beforeMs - DEMO_TTL_MS - 1000);
    expect(cutoffMs).toBeLessThanOrEqual(afterMs - DEMO_TTL_MS + 1000);

    // Fallback orphan profile deletion must also scope to id AND is_demo = true
    expect(fallbackDeleteFilters).toEqual([
      { col: "id", val: orphanedDemoId },
      { col: "is_demo", val: true },
    ]);
  });
});
