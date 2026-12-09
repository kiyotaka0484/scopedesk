import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { canSetMilestoneStatus } from "@/lib/project-rules";

vi.mock("server-only", () => ({}));

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockUpdateTag = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock("next/cache", () => ({
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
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
  createAdminClient: vi.fn(() => null),
}));

vi.mock("@/lib/demo/seed", () => ({
  resetDemoWorkspace: vi.fn(),
}));

vi.mock("@/lib/email/notifications", () => ({
  sendProposalToClientEmail: vi.fn(),
}));

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const MILESTONE_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";

function setupSupabaseMocks(options: {
  projectStatus: "draft" | "sent" | "approved" | "completed";
  milestoneUpdateResult: {
    data?: { id: string } | null;
    error: { code?: string; message: string; details?: string | null; hint?: string | null } | null;
  };
}) {
  mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID, email: "owner@studio.test" } } });

  const updateSpy = vi.fn();

  mockFrom.mockImplementation((table: string) => {
    if (table === "projects") {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: PROJECT_ID,
                  status: options.projectStatus,
                  public_slug: "brand-refresh-abc12345",
                },
                error: null,
              }),
            }),
          }),
        }),
      };
    }

    if (table === "milestones") {
      return {
        update: (payload: unknown) => {
          updateSpy(payload);
          const chain = {
            eq: () => chain,
            select: () => ({
              maybeSingle: async () => options.milestoneUpdateResult,
            }),
            then: (resolve: (val: unknown) => void) => resolve(options.milestoneUpdateResult),
          };
          return chain;
        },
      };
    }

    throw new Error(`Unexpected table access in test: ${table}`);
  });

  return { updateSpy };
}

describe("milestone status regression (Phase 11)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks Paid and In progress on draft/sent projects and allows all statuses on approved projects", () => {
    expect(canSetMilestoneStatus("draft", "paid").ok).toBe(false);
    expect(canSetMilestoneStatus("draft", "in_progress").ok).toBe(false);
    expect(canSetMilestoneStatus("draft", "pending").ok).toBe(true);

    expect(canSetMilestoneStatus("sent", "paid").ok).toBe(false);
    expect(canSetMilestoneStatus("sent", "in_progress").ok).toBe(false);
    expect(canSetMilestoneStatus("sent", "pending").ok).toBe(true);

    expect(canSetMilestoneStatus("approved", "pending").ok).toBe(true);
    expect(canSetMilestoneStatus("approved", "in_progress").ok).toBe(true);
    expect(canSetMilestoneStatus("approved", "paid").ok).toBe(true);

    // Completed projects are read-only until reopened
    expect(canSetMilestoneStatus("completed", "paid").ok).toBe(false);
    expect(canSetMilestoneStatus("completed", "in_progress").ok).toBe(false);
    expect(canSetMilestoneStatus("completed", "pending").ok).toBe(false);
  });

  it("does not reference scope_items-only columns inside the same PL/pgSQL IF condition as tg_table_name", () => {
    const schemaSql = readFileSync(path.join(process.cwd(), "supabase", "schema.sql"), "utf8");
    const guardMatch = schemaSql.match(
      /create or replace function public\.guard_locked_scope\(\)[\s\S]*?\$\$;/i,
    );
    expect(guardMatch).not.toBeNull();
    const fnBody = guardMatch![0];

    // Regression guard for Postgres 42703: `if tg_table_name = 'scope_items' and new.description ...`
    // evaluates `new.description` during expression planning even when triggered on `milestones`.
    expect(fnBody).not.toMatch(/if\s+tg_table_name\s*=\s*'scope_items'\s+and\s+[\s\S]*?new\.description/i);
    expect(fnBody).not.toMatch(/if\s+tg_table_name\s*=\s*'milestones'\s+and\s+[\s\S]*?new\.amount/i);
  });

  it("succeeds when marking a pending milestone Paid on an approved project", async () => {
    const { updateMilestoneStatusAction } = await import("@/app/dashboard/actions");
    const { updateSpy } = setupSupabaseMocks({
      projectStatus: "approved",
      milestoneUpdateResult: { data: { id: MILESTONE_ID }, error: null },
    });

    const result = await updateMilestoneStatusAction({
      projectId: PROJECT_ID,
      milestoneId: MILESTONE_ID,
      status: "paid",
    });

    expect(result).toEqual({ ok: true });
    expect(updateSpy).toHaveBeenCalledWith({ status: "paid" });
    expect(mockUpdateTag).toHaveBeenCalledWith(`workspace:${USER_ID}`);
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/dashboard/projects/${PROJECT_ID}`);
  });

  it("blocks In progress and Paid on draft/sent projects before touching milestones table", async () => {
    const { updateMilestoneStatusAction } = await import("@/app/dashboard/actions");
    const { updateSpy } = setupSupabaseMocks({
      projectStatus: "sent",
      milestoneUpdateResult: { data: { id: MILESTONE_ID }, error: null },
    });

    const paidRes = await updateMilestoneStatusAction({
      projectId: PROJECT_ID,
      milestoneId: MILESTONE_ID,
      status: "paid",
    });
    expect(paidRes.ok).toBe(false);
    expect(updateSpy).not.toHaveBeenCalled();

    const inProgRes = await updateMilestoneStatusAction({
      projectId: PROJECT_ID,
      milestoneId: MILESTONE_ID,
      status: "in_progress",
    });
    expect(inProgRes.ok).toBe(false);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("logs structured Postgres error fields and surfaces a specific safe error message on DB failure", async () => {
    const { updateMilestoneStatusAction } = await import("@/app/dashboard/actions");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    setupSupabaseMocks({
      projectStatus: "approved",
      milestoneUpdateResult: {
        data: null,
        error: {
          code: "42501",
          message: "This proposal is signed and locked. Use a change order instead.",
          details: "milestones_guard_locked",
          hint: null,
        },
      },
    });

    const result = await updateMilestoneStatusAction({
      projectId: PROJECT_ID,
      milestoneId: MILESTONE_ID,
      status: "paid",
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain("locked");
    expect(errorSpy).toHaveBeenCalledWith(
      "[update-milestone-status]",
      expect.objectContaining({
        code: "42501",
        message: "This proposal is signed and locked. Use a change order instead.",
        details: "milestones_guard_locked",
      }),
    );

    errorSpy.mockRestore();
  });
});
