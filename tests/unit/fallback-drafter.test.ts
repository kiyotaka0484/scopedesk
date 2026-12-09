import { describe, expect, it } from "vitest";

import {
  build403030Milestones,
  classifyProjectIntent,
  draftScopeFallback,
  extractBudget,
  extractClientName,
  extractCounts,
  extractDeadline,
  mergeExclusions,
  parseBriefSignals,
} from "@/lib/ai/fallback-drafter";
import { roundCurrency } from "@/lib/projects";
import { aiDraftOutputSchema } from "@/lib/validations";

const FIXED_NOW = Date.UTC(2026, 11, 9, 12, 0, 0); // 2026-12-09T12:00:00Z
const BACKEND_BUZZWORDS = /\b(auth|authentication|database|postgres|supabase|sql|api\b|backend)\b/i;

function sumMilestones(draft: ReturnType<typeof draftScopeFallback>) {
  return roundCurrency(draft.milestones.reduce((acc, m) => acc + m.amount, 0));
}

describe("draftScopeFallback — deterministic intent classifier & extractor", () => {
  it("handles the short brief 'website redesign, $18k, 6 pages' accurately", () => {
    const brief = "website redesign, $18k, 6 pages";
    const signals = parseBriefSignals(brief, FIXED_NOW);
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(signals.intent).toBe("website");
    expect(signals.budget).toBe(18000);
    expect(signals.counts.pages).toBe(6);
    expect(signals.mentionsBackendTech).toBe(false);

    expect(draft.title).toBe("Website Redesign (6 Pages)");
    expect(draft.deliverables.some((d) => d.title.includes("6 pages"))).toBe(true);
    expect(draft.outOfScope.some((o) => o.title.includes("6 pages"))).toBe(true);

    // Exact 40/30/30 split summing to $18,000
    expect(draft.milestones.map((m) => m.amount)).toEqual([7200, 5400, 5400]);
    expect(sumMilestones(draft)).toBe(18000);

    // Must never invent auth/database/API deliverables when unmentioned
    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("drafts branding & logo briefs with named client, deadline, and mapped exclusions", () => {
    const brief =
      "Client: Northwind Coffee Co.\nWe need a brand identity refresh and logo suite in 5 weeks around $12k. Packaging dielines are out of scope for Phase 2.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("branding");
    expect(draft.title).toContain("Brand Identity");
    expect(draft.clientName).toBe("Northwind Coffee Co");
    expect(draft.milestones.map((m) => m.amount)).toEqual([4800, 3600, 3600]);
    expect(sumMilestones(draft)).toBe(12000);
    expect(draft.milestones[2].dueDate).toBe("2027-01-13"); // +35 days
    expect(draft.outOfScope.some((o) => /packaging/i.test(o.title))).toBe(true);
    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("drafts a mobile app brief without inventing backend/auth deliverables when unmentioned", () => {
    const brief =
      "We're with SwiftRoute looking to design and build an iOS and Android mobile app with 12 screens. Budget is 18,000 USD, targeting launch by March 15.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("mobile_app");
    expect(draft.clientName).toBe("SwiftRoute");
    expect(draft.title).toBe("Mobile App Design & Build (12 Screens)");
    expect(draft.deliverables.some((d) => d.title.includes("12 screens"))).toBe(true);
    expect(draft.outOfScope.some((o) => o.title.includes("12 screens"))).toBe(true);
    expect(sumMilestones(draft)).toBe(18000);
    expect(draft.milestones[2].dueDate).toBe("2027-03-15");

    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("includes auth/database/API deliverable ONLY when the brief explicitly requests backend tech", () => {
    const brief =
      "Client: PulseFit. Build a React Native mobile app with 10 screens, OAuth authentication, PostgreSQL database, and REST API integration. Budget 24,500 USD in 8 weeks.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("mobile_app");
    expect(draft.clientName).toBe("PulseFit");
    expect(sumMilestones(draft)).toBe(24500);
    expect(draft.milestones.map((m) => m.amount)).toEqual([9800, 7350, 7350]);
    expect(
      draft.deliverables.some((d) => /authentication|database|api/i.test(d.title)),
    ).toBe(true);
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("extracts South Asian lakh budgets ('BDT 1.5 lakh') and product counts for e-commerce briefs", () => {
    const brief =
      "Need a Shopify online store for Dhaka Craft Co with 45 products, budget BDT 1.5 lakh, delivered in 4 weeks.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("ecommerce");
    expect(extractBudget(brief)).toBe(150000);
    expect(extractCounts(brief).products).toBe(45);
    expect(draft.clientName).toBe("Dhaka Craft Co");
    expect(draft.title).toBe("Shopify E-Commerce Store Build");
    expect(draft.deliverables.some((d) => d.description.includes("45 products"))).toBe(true);
    expect(draft.outOfScope.some((o) => o.title.includes("45 products"))).toBe(true);
    expect(draft.milestones.map((m) => m.amount)).toEqual([60000, 45000, 45000]);
    expect(sumMilestones(draft)).toBe(150000);
    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("drafts marketing/SEO briefs accurately without backend deliverables", () => {
    const brief =
      "We're Apex Dental looking for a technical SEO audit and Google Ads campaign to grow patient leads. Budget 7,500 EUR over 6 weeks.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("marketing_seo");
    expect(draft.clientName).toBe("Apex Dental");
    expect(draft.title).toContain("SEO");
    expect(draft.milestones.map((m) => m.amount)).toEqual([3000, 2250, 2250]);
    expect(sumMilestones(draft)).toBe(7500);
    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("drafts video production briefs with video count and ISO deadline", () => {
    const brief =
      "Client: Kestrel Robotics\nLooking for 3 product explainer videos with motion graphics for $9,000, deadline 2027-02-20.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("video");
    expect(extractDeadline(brief, FIXED_NOW)?.finalDueDate).toBe("2027-02-20");
    expect(draft.clientName).toBe("Kestrel Robotics");
    expect(draft.title).toBe("Video Production & Editing (3 Videos)");
    expect(draft.milestones.map((m) => m.amount)).toEqual([3600, 2700, 2700]);
    expect(sumMilestones(draft)).toBe(9000);
    expect(draft.milestones[2].dueDate).toBe("2027-02-20");
    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("drafts copywriting briefs with page count and clean exclusions", () => {
    const brief =
      "Need conversion website copywriting for 5 pages for Harbor Health around $4,750 in 3 weeks. Exclude website design and photography.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("copywriting");
    expect(draft.clientName).toBe("Harbor Health");
    expect(draft.title).toBe("Conversion Copywriting (5 Pages)");
    expect(draft.milestones.map((m) => m.amount)).toEqual([1900, 1425, 1425]);
    expect(sumMilestones(draft)).toBe(4750);
    expect(draft.outOfScope.some((o) => /website design/i.test(o.title))).toBe(true);
    expect(draft.outOfScope.some((o) => /photography/i.test(o.title))).toBe(true);
    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("handles generic consulting briefs and rounds odd 40/30/30 splits to exact budget", () => {
    const brief =
      "Need quarterly operational advisory workshops and process documentation for our leadership team, budget $11,111.";
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("generic");
    expect(draft.title).toBe("Scoped Consulting & Delivery Engagement");
    expect(draft.clientName).toBe("Prospective Client");
    expect(sumMilestones(draft)).toBe(11111);
    for (const d of draft.deliverables) {
      expect(BACKEND_BUZZWORDS.test(`${d.title} ${d.description}`)).toBe(false);
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("never pastes raw sentences from the brief into outOfScope items", () => {
    const rawExclusionSentence =
      "Please exclude whatever chaotic Friday afternoon ideas our VP invents during Phase 2 later";
    const brief = `Website redesign for Brightleaf Studio, 8 pages, $14k. ${rawExclusionSentence}.`;
    const draft = draftScopeFallback(brief, FIXED_NOW);

    expect(classifyProjectIntent(brief)).toBe("website");
    expect(draft.clientName).toBe("Brightleaf Studio");
    expect(sumMilestones(draft)).toBe(14000);
    for (const item of draft.outOfScope) {
      expect(item.title.toLowerCase()).not.toContain("chaotic");
      expect(item.title.toLowerCase()).not.toContain("friday afternoon");
      expect(item.description.toLowerCase()).not.toContain("chaotic");
      expect(item.description.toLowerCase()).not.toContain("friday afternoon");
    }
    expect(aiDraftOutputSchema.safeParse(draft).success).toBe(true);
  });

  it("extracts client names from sign-offs and ignores generic topic words", () => {
    expect(extractClientName("Website redesign needed ASAP.\n\nThanks,\nDr. Nadia Rahman")).toBe(
      "Dr. Nadia Rahman",
    );
    expect(extractClientName("Budget for Website around $10k")).toBe("Prospective Client");
    expect(extractBudget("Budget is BDT 1.2 crore for enterprise portal")).toBe(12_000_000);
  });

  it("deduplicates merged exclusions and preserves exact 40/30/30 milestone sums with odd cents", () => {
    const merged = mergeExclusions(
      [
        {
          id: "paid_ads",
          pattern: /ads/i,
          title: "Paid advertising & media buying",
          description: "From brief",
        },
      ],
      [
        {
          title: "Paid advertising & ongoing marketing retainers",
          description: "Duplicate prefix should be skipped",
        },
        { title: "Ongoing maintenance", description: "Kept" },
      ],
    );
    expect(merged).toHaveLength(2);
    expect(merged[0]?.description).toBe("From brief");

    const schedule = build403030Milestones(1000.01, null, FIXED_NOW);
    expect(schedule).toHaveLength(3);
    expect(roundCurrency(schedule.reduce((s, m) => s + m.amount, 0))).toBe(1000.01);
  });
});
