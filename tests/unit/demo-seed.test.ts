import { describe, expect, it } from "vitest";

import {
  buildChangeOrderInsertRows,
  buildDemoProjects,
  buildMilestoneInsertRows,
  buildScopeInsertRows,
} from "@/lib/demo/seed-data";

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
    }
  });
});
