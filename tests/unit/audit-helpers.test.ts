import { describe, expect, it } from "vitest";

import {
  buildCanonicalChangeOrderSnapshot,
  buildCanonicalScopeSnapshot,
  canApproveProposal,
  canDecideChangeOrder,
  canRequestChangeOrder,
  computeSha256Hex,
  hashIpAddress,
  normalizeMoney,
} from "@/lib/audit-helpers";

describe("audit-helpers", () => {
  it("normalizes money values consistently", () => {
    expect(normalizeMoney(12500)).toBe("12500.00");
    expect(normalizeMoney("12500.5")).toBe("12500.50");
    expect(normalizeMoney(Number.NaN)).toBe("0.00");
  });

  it("produces identical SHA-256 hashes regardless of input ordering or whitespace", () => {
    const snapshotA = buildCanonicalScopeSnapshot({
      title: "  Brand Identity Refresh ",
      summary: " Refresh identity ",
      totalAmount: 12500,
      currency: "usd",
      scopeItems: [
        { title: "Logo suite", description: null, type: "deliverable", sort_order: 1 },
        { title: "Discovery", description: "Kickoff", type: "deliverable", sort_order: 0 },
        { title: "Packaging", description: undefined, type: "out_of_scope", sort_order: 2 },
      ],
      milestones: [
        { title: "Final", amount: "7500", due_date: null, sort_order: 1 },
        { title: "Deposit", amount: 5000, due_date: "2026-12-20", sort_order: 0 },
      ],
    });

    const snapshotB = buildCanonicalScopeSnapshot({
      title: "Brand Identity Refresh",
      summary: "Refresh identity",
      totalAmount: "12500.00",
      currency: "USD",
      scopeItems: [
        { title: "Packaging", description: "", type: "out_of_scope", sort_order: 2 },
        { title: "Discovery", description: "Kickoff", type: "deliverable", sort_order: 0 },
        { title: "Logo suite", description: "", type: "deliverable", sort_order: 1 },
      ],
      milestones: [
        { title: "Deposit", amount: "5000.00", due_date: "2026-12-20", sort_order: 0 },
        { title: "Final", amount: 7500, due_date: "", sort_order: 1 },
      ],
    });

    expect(snapshotA).toBe(snapshotB);
    const hashA = computeSha256Hex(snapshotA);
    const hashB = computeSha256Hex(snapshotB);
    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
  });

  it("changes SHA-256 hash when any agreed term changes", () => {
    const base = buildCanonicalScopeSnapshot({
      title: "Website",
      summary: "Build site",
      totalAmount: 10000,
      currency: "USD",
      scopeItems: [{ title: "Home page", description: "", type: "deliverable", sort_order: 0 }],
      milestones: [{ title: "Deposit", amount: 10000, due_date: "", sort_order: 0 }],
    });

    const altered = buildCanonicalScopeSnapshot({
      title: "Website",
      summary: "Build site",
      totalAmount: 10001,
      currency: "USD",
      scopeItems: [{ title: "Home page", description: "", type: "deliverable", sort_order: 0 }],
      milestones: [{ title: "Deposit", amount: 10001, due_date: "", sort_order: 0 }],
    });

    expect(computeSha256Hex(base)).not.toBe(computeSha256Hex(altered));
  });

  it("hashes change orders and IP addresses deterministically with salt", () => {
    const coSnap = buildCanonicalChangeOrderSnapshot({
      orderId: "co-1",
      projectId: "proj-1",
      title: "Extra page",
      description: null,
      addedAmount: 750,
      addedDays: 3,
    });
    expect(computeSha256Hex(coSnap)).toMatch(/^[a-f0-9]{64}$/);

    const ip1 = hashIpAddress("203.0.113.10", "salt-a");
    const ip2 = hashIpAddress("203.0.113.10", "salt-b");
    expect(ip1).toMatch(/^[a-f0-9]{64}$/);
    expect(ip1).not.toContain("203.0.113.10");
    expect(ip1).not.toBe(ip2);
  });

  it("enforces proposal and change-order state guards", () => {
    expect(canApproveProposal("draft", null)).toMatchObject({ ok: false, status: 404 });
    expect(canApproveProposal("sent", null)).toEqual({ ok: true });
    expect(canApproveProposal("approved", "2026-12-01T00:00:00Z")).toMatchObject({
      ok: false,
      status: 409,
    });

    expect(canRequestChangeOrder("sent")).toMatchObject({ ok: false, status: 409 });
    expect(canRequestChangeOrder("completed")).toMatchObject({ ok: false, status: 409 });
    expect(canRequestChangeOrder("approved")).toEqual({ ok: true });

    expect(canDecideChangeOrder("sent", null)).toMatchObject({ ok: false, status: 409 });
    expect(canDecideChangeOrder("approved", null)).toMatchObject({ ok: false, status: 404 });
    expect(
      canDecideChangeOrder("approved", { status: "approved", requested_by: "agency" }),
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      canDecideChangeOrder("approved", { status: "pending", requested_by: "client" }),
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      canDecideChangeOrder("approved", { status: "pending", requested_by: "agency" }),
    ).toEqual({ ok: true });
  });
});
