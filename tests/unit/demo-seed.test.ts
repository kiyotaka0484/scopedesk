import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildCanonicalScopeSnapshot, computeSha256Hex } from "@/lib/audit-helpers";
import {
  assertValidSeedWorkspace,
  buildChangeOrderInsertRows,
  buildDemoProjects,
  buildMilestoneInsertRows,
  buildProjectInsertRows,
  buildScopeInsertRows,
} from "@/lib/demo/seed-data";
import { isMoneyPlanBalanced } from "@/lib/projects";

function assertHomogeneousKeys(rows: Record<string, unknown>[]) {
  if (rows.length <= 1) return;
  const expectedKeys = Object.keys(rows[0]).sort();
  for (const row of rows.slice(1)) {
    expect(Object.keys(row).sort()).toEqual(expectedKeys);
  }
}

describe("demo seed row builders", () => {
  it("produces PostgREST-safe homogeneous rows with no null NOT-NULL columns", () => {
    const projects = buildDemoProjects(Date.UTC(2026, 11, 9, 12, 0, 0));
    expect(projects).toHaveLength(3);

    for (const spec of projects) {
      const scopeRows = buildScopeInsertRows("00000000-0000-0000-0000-000000000001", spec.scope);
      assertHomogeneousKeys(scopeRows);
      for (const row of scopeRows) {
        expect(typeof row.is_completed).toBe("boolean");
        expect(row.type === "deliverable" || row.type === "out_of_scope").toBe(true);
        if (row.type === "out_of_scope") {
          expect(row.is_completed).toBe(false);
        }
        expect(row.description === null || typeof row.description === "string").toBe(true);
      }

      const milestoneRows = buildMilestoneInsertRows(
        "00000000-0000-0000-0000-000000000001",
        spec.milestones,
      );
      assertHomogeneousKeys(milestoneRows);
      for (const row of milestoneRows) {
        expect(typeof row.amount).toBe("number");
        expect(row.amount).toBeGreaterThanOrEqual(0);
        expect(["pending", "in_progress", "paid"]).toContain(row.status);
      }

      const coRows = buildChangeOrderInsertRows(
        "00000000-0000-0000-0000-000000000001",
        spec.changeOrders,
      );
      assertHomogeneousKeys(coRows);
      for (const row of coRows) {
        if (row.status === "pending") {
          expect(row.approved_at).toBeNull();
          expect(row.approved_by_name).toBeNull();
        } else {
          expect(typeof row.approved_at).toBe("string");
          expect(typeof row.approved_by_name).toBe("string");
        }
      }

      expect(
        isMoneyPlanBalanced({
          baseAmount: spec.project.total_amount ?? 0,
          milestones: milestoneRows,
          changeOrders: coRows,
        }),
      ).toBe(true);
    }
  });

  it("batches all 3 projects and child tables into PostgREST-homogeneous bulk payloads", () => {
    const specs = buildDemoProjects(Date.UTC(2026, 11, 9, 12, 0, 0));
    let counter = 0;
    const batched = buildProjectInsertRows(
      "00000000-0000-0000-0000-000000000099",
      specs,
      (title) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-12345678`,
      () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
      "2026-12-09T12:00:00.000Z",
    );

    expect(batched.projectRows).toHaveLength(3);
    assertHomogeneousKeys(batched.projectRows);
    assertHomogeneousKeys(batched.scopeRows);
    assertHomogeneousKeys(batched.milestoneRows);
    assertHomogeneousKeys(batched.changeOrderRows);
    assertHomogeneousKeys(batched.auditEventRows);

    // Every child row references one of the 3 pre-generated project IDs
    const projectIds = new Set(batched.projectRows.map((p) => p.id));
    expect(projectIds.size).toBe(3);
    for (const row of batched.scopeRows) expect(projectIds.has(row.project_id)).toBe(true);
    for (const row of batched.milestoneRows) expect(projectIds.has(row.project_id)).toBe(true);
    for (const row of batched.changeOrderRows) expect(projectIds.has(row.project_id)).toBe(true);
    for (const row of batched.auditEventRows) expect(projectIds.has(row.project_id)).toBe(true);

    // Sent project carries explicit nulls for approval columns and hash
    const sentProject = batched.projectRows.find((p) => p.status === "sent");
    expect(sentProject?.approved_by_name).toBeNull();
    expect(sentProject?.approved_at).toBeNull();
    expect(sentProject?.locked_at).toBeNull();
    expect(sentProject?.signed_document_hash).toBeNull();
  });

  it("computes real canonical SHA-256 signed_document_hash and matching audit_events for signed seeded projects", () => {
    const specs = buildDemoProjects(Date.UTC(2026, 11, 9, 12, 0, 0));
    let counter = 0;
    const batched = buildProjectInsertRows(
      "00000000-0000-0000-0000-000000000099",
      specs,
      (title) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-12345678`,
      () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
      "2026-12-09T12:00:00.000Z",
    );

    const signedProjects = batched.projectRows.filter(
      (p) => p.status === "approved" || p.status === "completed",
    );
    expect(signedProjects).toHaveLength(2);

    for (const proj of signedProjects) {
      expect(proj.signed_document_hash).toMatch(/^[a-f0-9]{64}$/);

      // Recompute canonical SHA-256 independently from seeded scope items & base milestones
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
      expect(proj.signed_document_hash).toBe(expectedHash);

      // Must have sent, viewed, and approved audit events matching the hash
      const events = batched.auditEventRows.filter((e) => e.project_id === proj.id);
      const types = events.map((e) => e.event_type);
      expect(types).toContain("sent");
      expect(types).toContain("viewed");
      expect(types).toContain("approved");

      const approvedEvent = events.find((e) => e.event_type === "approved");
      expect(approvedEvent?.document_hash).toBe(expectedHash);
      expect(approvedEvent?.actor_name).toBe(proj.approved_by_name);
    }

    // Completed project also carries change_approved, change_rejected, and completed events
    const completedProj = batched.projectRows.find((p) => p.status === "completed")!;
    const completedEvents = batched.auditEventRows.filter((e) => e.project_id === completedProj.id);
    expect(completedEvents.map((e) => e.event_type)).toEqual(
      expect.arrayContaining([
        "sent",
        "viewed",
        "approved",
        "change_quoted",
        "change_approved",
        "change_rejected",
        "completed",
      ]),
    );

    expect(() => assertValidSeedWorkspace(batched)).not.toThrow();
  });

  it("fails assertValidSeedWorkspace if any seeded approved/completed project has null hash, null approved_by_name, or zero audit events", () => {
    const specs = buildDemoProjects(Date.UTC(2026, 11, 9, 12, 0, 0));
    const buildFresh = () => {
      let counter = 0;
      return buildProjectInsertRows(
        "00000000-0000-0000-0000-000000000099",
        specs,
        (title) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-12345678`,
        () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
        "2026-12-09T12:00:00.000Z",
      );
    };

    const missingHash = buildFresh();
    missingHash.projectRows.find((p) => p.status === "approved")!.signed_document_hash = null;
    expect(() => assertValidSeedWorkspace(missingHash)).toThrow(/signed_document_hash/i);

    const missingSigner = buildFresh();
    missingSigner.projectRows.find((p) => p.status === "approved")!.approved_by_name = null;
    expect(() => assertValidSeedWorkspace(missingSigner)).toThrow(/approval metadata/i);

    const noAuditEvents = buildFresh();
    const approvedId = noAuditEvents.projectRows.find((p) => p.status === "approved")!.id;
    noAuditEvents.auditEventRows = noAuditEvents.auditEventRows.filter(
      (e) => e.project_id !== approvedId,
    );
    expect(() => assertValidSeedWorkspace(noAuditEvents)).toThrow(/zero audit_events/i);
  });

  it("seeds demo sandboxes on the Free tier with valid signed hashes and audit_events via seedDemoWorkspace", async () => {
    const { seedDemoWorkspace } = await import("@/lib/demo/seed");
    const writes: Record<string, unknown> = {};

    const fakeAdmin = {
      from: (table: string) => ({
        insert: async (rows: unknown) => {
          writes[table] = rows;
          return { error: null };
        },
        upsert: async (row: unknown) => {
          writes[table] = row;
          return { error: null };
        },
      }),
    };

    await seedDemoWorkspace(
      fakeAdmin as unknown as Parameters<typeof seedDemoWorkspace>[0],
      "00000000-0000-4000-8000-000000000099",
    );

    expect(writes.profiles).toMatchObject({
      plan_tier: "free",
      is_demo: true,
    });

    const projects = writes.projects as Array<Record<string, unknown>>;
    const auditEvents = writes.audit_events as Array<Record<string, unknown>>;
    expect(projects).toHaveLength(3);
    for (const p of projects) {
      if (p.status === "approved" || p.status === "completed") {
        expect(p.signed_document_hash).toMatch(/^[a-f0-9]{64}$/);
        expect(typeof p.approved_by_name).toBe("string");
        const events = auditEvents.filter((e) => e.project_id === p.id);
        expect(events.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
