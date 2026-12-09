import { describe, expect, it } from "vitest";

import {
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
      () => `00000000-0000-4000-8000-00000000000${++counter}`,
      "2026-12-09T12:00:00.000Z",
    );

    expect(batched.projectRows).toHaveLength(3);
    assertHomogeneousKeys(batched.projectRows);
    assertHomogeneousKeys(batched.scopeRows);
    assertHomogeneousKeys(batched.milestoneRows);
    assertHomogeneousKeys(batched.changeOrderRows);

    // Every child row references one of the 3 pre-generated project IDs
    const projectIds = new Set(batched.projectRows.map((p) => p.id));
    expect(projectIds.size).toBe(3);
    for (const row of batched.scopeRows) expect(projectIds.has(row.project_id)).toBe(true);
    for (const row of batched.milestoneRows) expect(projectIds.has(row.project_id)).toBe(true);
    for (const row of batched.changeOrderRows) expect(projectIds.has(row.project_id)).toBe(true);

    // Sent project carries explicit nulls for approval columns (check constraint consistency)
    const sentProject = batched.projectRows.find((p) => p.status === "sent");
    expect(sentProject?.approved_by_name).toBeNull();
    expect(sentProject?.approved_at).toBeNull();
    expect(sentProject?.locked_at).toBeNull();
  });
});
