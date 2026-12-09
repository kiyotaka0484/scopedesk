import { describe, expect, it } from "vitest";

import { draftScopeFallback } from "@/lib/ai/fallback-drafter";
import { aiDraftOutputSchema } from "@/lib/validations";

describe("draftScopeFallback", () => {
  it("extracts client, budget, and hinted exclusions for brand briefs", () => {
    const draft = draftScopeFallback(
      "Client: Northwind Coffee Co.\nWe need a brand identity & logo system around $12k. Packaging is out of scope for Phase 2.",
    );

    expect(draft.title).toContain("Brand Identity");
    expect(draft.clientName).toBe("Northwind Coffee Co");
    const total = draft.milestones.reduce((sum, m) => sum + m.amount, 0);
    expect(total).toBe(12000);
    expect(draft.outOfScope.some((item) => /packaging/i.test(item.title))).toBe(true);
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("handles SaaS/MVP briefs with comma-formatted budgets", () => {
    const draft = draftScopeFallback(
      "We're with Acme Analytics looking to build a SaaS MVP dashboard with Stripe auth for $18,500.",
    );

    expect(draft.title).toContain("Product MVP");
    expect(draft.clientName).toBe("Acme Analytics");
    const total = draft.milestones.reduce((sum, m) => sum + m.amount, 0);
    expect(total).toBe(18500);
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("handles marketing website redesign briefs", () => {
    const draft = draftScopeFallback(
      "Looking for a website redesign with CMS and technical SEO. Skip paid ads for now.",
    );

    expect(draft.title).toContain("Website Redesign");
    expect(draft.deliverables.length).toBeGreaterThanOrEqual(4);
    expect(draft.outOfScope.length).toBeGreaterThanOrEqual(3);
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("falls back cleanly to a generic consulting engagement", () => {
    const draft = draftScopeFallback(
      "Need quarterly operational advisory workshops and process documentation for our team.",
    );

    expect(draft.title).toBe("Scoped Consulting & Delivery Engagement");
    expect(draft.clientName).toBe("Prospective Client");
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });
});
