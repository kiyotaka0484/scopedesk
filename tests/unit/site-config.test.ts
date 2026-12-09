import { describe, expect, it } from "vitest";

import { pluralize } from "@/lib/format";
import { defaultEmailFooterNote, getSiteConfig, LEGAL_LAST_UPDATED } from "@/lib/site-config";

describe("site-config (legal & branding configuration)", () => {
  it("renders neutral fallbacks and zero bracket placeholders when env vars are unset", () => {
    const cfg = getSiteConfig({});
    expect(cfg.companyName).toBeNull();
    expect(cfg.copyrightHolder).toBe("ScopeDesk");
    expect(cfg.operatorLabel).toBe("the operator of this site");
    expect(cfg.supportEmail).toBeNull();
    expect(cfg.jurisdiction).toBeNull();
    expect(cfg.jurisdictionLabel).toBe("the applicable jurisdiction of the site operator");
    expect(cfg.legalLastUpdated).toBe(LEGAL_LAST_UPDATED);

    for (const value of [
      cfg.copyrightHolder,
      cfg.operatorLabel,
      cfg.jurisdictionLabel,
      cfg.legalLastUpdated,
      defaultEmailFooterNote(cfg),
    ]) {
      expect(value).not.toMatch(/\[COMPANY NAME\]|\[SUPPORT EMAIL\]|\[JURISDICTION\]|\[DATE\]/);
    }
  });

  it("uses configured public env vars when provided", () => {
    const cfg = getSiteConfig({
      companyName: "Acme Digital LLC",
      supportEmail: "legal@acme.example",
      jurisdiction: "the State of New York, United States",
    });

    expect(cfg.companyName).toBe("Acme Digital LLC");
    expect(cfg.copyrightHolder).toBe("Acme Digital LLC");
    expect(cfg.operatorLabel).toBe("Acme Digital LLC");
    expect(cfg.supportEmail).toBe("legal@acme.example");
    expect(cfg.jurisdiction).toBe("the State of New York, United States");
    expect(cfg.jurisdictionLabel).toBe("the State of New York, United States");
    expect(defaultEmailFooterNote(cfg)).toContain("Acme Digital LLC");
    expect(defaultEmailFooterNote(cfg)).toContain("legal@acme.example");
  });

  it("strips accidental bracket placeholders and falls back cleanly", () => {
    const cfg = getSiteConfig({
      companyName: "[COMPANY NAME]",
      supportEmail: "[SUPPORT EMAIL]",
      jurisdiction: "[JURISDICTION]",
    });

    expect(cfg.companyName).toBeNull();
    expect(cfg.operatorLabel).toBe("the operator of this site");
    expect(cfg.supportEmail).toBeNull();
    expect(cfg.jurisdiction).toBeNull();
  });
});

describe("pluralize helper", () => {
  it("guarantees spacing and singular/plural forms", () => {
    expect(pluralize(0, "milestone")).toBe("0 milestones");
    expect(pluralize(1, "milestone")).toBe("1 milestone");
    expect(pluralize(3, "milestone")).toBe("3 milestones");
    expect(pluralize(1, "day")).toBe("1 day");
    expect(pluralize(5, "day")).toBe("5 days");
    expect(pluralize(2, "company", "companies")).toBe("2 companies");
    expect(pluralize(1, "company", "companies")).toBe("1 company");
  });
});
