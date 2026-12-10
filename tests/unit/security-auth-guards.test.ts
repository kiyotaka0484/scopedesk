import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { readFormString } from "@/lib/form-data";

vi.mock("server-only", () => ({}));

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockCreateAdminClient = vi.fn();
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
  createAdminClient: (...args: unknown[]) => mockCreateAdminClient(...args),
}));

vi.mock("@/lib/demo/seed", () => ({
  resetDemoWorkspace: vi.fn(),
}));

vi.mock("@/lib/email/notifications", () => ({
  sendProposalToClientEmail: vi.fn(),
}));

function walkFiles(dir: string, matcher: (name: string) => boolean, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, matcher, acc);
    } else if (entry.isFile() && matcher(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

const OTHER_PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const MILESTONE_ID = "22222222-2222-4222-8222-222222222222";
const CALLER_USER_ID = "33333333-3333-4333-8333-333333333333";

describe("authorization visibility and ownership guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ensures every app/api/**/route.ts file starts with an explicit AUTH comment", () => {
    const apiRoot = path.join(process.cwd(), "app", "api");
    const routeFiles = walkFiles(apiRoot, (name) => name === "route.ts");
    expect(routeFiles.length).toBeGreaterThanOrEqual(10);

    const missing: string[] = [];
    for (const file of routeFiles) {
      const content = readFileSync(file, "utf8");
      const firstLines = content.split(/\r?\n/).slice(0, 5).join("\n");
      if (!/\/\/\s*AUTH:\s*.+/.test(firstLines)) {
        missing.push(path.relative(process.cwd(), file));
      }
    }

    expect(missing).toEqual([]);
  });

  it("ensures every exported server action in dashboard and auth actions has an AUTH comment", () => {
    const actionFiles = [
      path.join(process.cwd(), "app", "dashboard", "actions.ts"),
      path.join(process.cwd(), "app", "(auth)", "actions.ts"),
    ];

    for (const file of actionFiles) {
      const lines = readFileSync(file, "utf8").split(/\r?\n/);
      const missingActions: string[] = [];
      for (let i = 0; i < lines.length; i += 1) {
        const match = lines[i].match(/^export\s+async\s+function\s+(\w+)/);
        if (!match) continue;
        const preceding = lines.slice(Math.max(0, i - 3), i).join("\n");
        if (!/\/\/\s*AUTH:\s*.+/.test(preceding)) {
          missingActions.push(`${path.relative(process.cwd(), file)}:${match[1]}`);
        }
      }
      expect(missingActions).toEqual([]);
    }
  });

  it("rejects non-owners in requireOwnedProject and dashboard actions without ever invoking createAdminClient", async () => {
    const eqCalls: Array<[string, unknown]> = [];
    const touchedTables: string[] = [];

    mockGetUser.mockResolvedValue({
      data: { user: { id: CALLER_USER_ID, email: "attacker@example.com" } },
    });

    mockFrom.mockImplementation((table: string) => {
      touchedTables.push(table);
      if (table === "projects") {
        const chain = {
          select: () => chain,
          eq: (col: string, val: unknown) => {
            eqCalls.push([col, val]);
            return chain;
          },
          maybeSingle: async () => ({ data: null, error: null }),
        };
        return chain;
      }
      throw new Error(`Non-owner should never touch child table: ${table}`);
    });

    const { requireOwnedProject } = await import("@/lib/auth/require-owned-project");
    const owned = await requireOwnedProject(OTHER_PROJECT_ID);
    expect(owned).toEqual({ ok: false, status: 404, error: "Project not found." });
    expect(eqCalls).toContainEqual(["id", OTHER_PROJECT_ID]);
    expect(eqCalls).toContainEqual(["user_id", CALLER_USER_ID]);
    expect(mockCreateAdminClient).not.toHaveBeenCalled();

    const {
      updateMilestoneStatusAction,
      createChangeOrderAction,
      deleteProjectAction,
      updateProjectStatusAction,
    } = await import("@/app/dashboard/actions");

    const msRes = await updateMilestoneStatusAction({
      projectId: OTHER_PROJECT_ID,
      milestoneId: MILESTONE_ID,
      status: "paid",
    });
    expect(msRes).toMatchObject({ ok: false, status: 404 });

    const coRes = await createChangeOrderAction({
      projectId: OTHER_PROJECT_ID,
      title: "Unauthorized add-on",
      description: "Should fail ownership check",
      addedAmount: "500",
      addedDays: "2",
    });
    expect(coRes).toMatchObject({ ok: false, status: 404 });

    const delRes = await deleteProjectAction(OTHER_PROJECT_ID);
    expect(delRes).toMatchObject({ ok: false, status: 404 });

    const statusRes = await updateProjectStatusAction({
      projectId: OTHER_PROJECT_ID,
      status: "completed",
    });
    expect(statusRes).toMatchObject({ ok: false, status: 404 });

    expect(touchedTables.every((t) => t === "projects")).toBe(true);
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it("returns 401 when unauthenticated and 400 for invalid UUIDs in requireOwnedProject", async () => {
    const { requireOwnedProject } = await import("@/lib/auth/require-owned-project");

    const badId = await requireOwnedProject("not-a-uuid");
    expect(badId).toMatchObject({ ok: false, status: 400 });

    mockGetUser.mockResolvedValue({ data: { user: null } });
    const unauth = await requireOwnedProject(OTHER_PROJECT_ID);
    expect(unauth).toMatchObject({ ok: false, status: 401 });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it("extracts strings safely via readFormString", () => {
    const fd = new FormData();
    fd.set("email", "owner@studio.test");
    fd.set("file", new Blob(["hello"]), "test.txt");
    expect(readFormString(fd, "email")).toBe("owner@studio.test");
    expect(readFormString(fd, "missing")).toBe("");
    expect(readFormString(fd, "file")).toBe("");
  });
});
