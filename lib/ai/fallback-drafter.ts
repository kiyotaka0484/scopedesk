import type { DraftedScope } from "@/lib/validations";

function dateFromNow(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function extractBudget(brief: string): number | null {
  // Match "$12,500", "$15k", "USD 8500", "£6,000", "12.5k budget"
  const kMatch = brief.match(/(?:[$€£]|USD|EUR|GBP|CAD|AUD)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    const num = Number(kMatch[1]) * 1000;
    if (Number.isFinite(num) && num >= 500 && num <= 1_000_000) return Math.round(num);
  }

  const fullMatch = brief.match(/(?:[$€£]|budget(?:\s+of|\s+is|:)?\s*|around\s+|about\s+)(\d{1,3}(?:,\d{3})+|\d{3,6})\b/i);
  if (fullMatch) {
    const num = Number(fullMatch[1].replace(/,/g, ""));
    if (Number.isFinite(num) && num >= 300 && num <= 1_000_000) return Math.round(num);
  }

  return null;
}

function extractClientName(brief: string): string {
  const explicit =
    brief.match(
      /(?:[Cc]lient|[Cc]ompany|[Ff]or|[Bb]rand|[Ss]tudio)\s*[:\-]\s*([A-Z][A-Za-z0-9&.' -]{2,40})/m,
    ) ??
    brief.match(
      /\b(?:we(?:'re| are)|i(?:'m| am))\s+(?:(?:with|at|from)\s+)?([A-Z][A-Za-z0-9&.' -]{2,36}?)(?=\s+(?:looking|needing|need|want|to|for|about|on|and)\b|[.,;\n]|$)/i,
    ) ??
    brief.match(/(?:best|thanks|regards|cheers),?\s*\n+\s*([A-Z][A-Za-z.' -]{2,36})/i);

  if (explicit?.[1]) {
    return explicit[1].trim().replace(/[.,;:]+$/, "");
  }

  return "Prospective Client";
}

function splitMilestones(total: number) {
  const first = Math.round(total * 0.4);
  const second = Math.round(total * 0.3);
  const third = Math.max(0, total - first - second);
  return [
    { title: "Kickoff deposit (40%)", amount: first, dueDate: dateFromNow(5) },
    { title: "Mid-project milestone sign-off (30%)", amount: second, dueDate: dateFromNow(21) },
    { title: "Final delivery & hand-off (30%)", amount: third, dueDate: dateFromNow(42) },
  ];
}

function extractHintedExclusions(brief: string): { title: string; description: string }[] {
  const extra: { title: string; description: string }[] = [];
  const sentences = brief.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean);

  for (const sentence of sentences) {
    if (/\b(phase\s*2|later|exclude|out of scope|not included|don't need|no need for|skip)\b/i.test(sentence)) {
      const cleaned = sentence.slice(0, 120).trim();
      if (cleaned.length >= 8) {
        extra.push({
          title: cleaned.length > 72 ? `${cleaned.slice(0, 69)}...` : cleaned,
          description: "Flagged from client brief as deferred or excluded from Phase 1.",
        });
      }
    }
    if (extra.length >= 2) break;
  }

  return extra;
}

/**
 * Deterministic client-brief parser used when AI_API_KEY is not configured.
 * Produces structured, realistic deliverables, Scope-Creep Shield exclusions,
 * and balanced milestones so demos work reliably without external API keys.
 */
export function draftScopeFallback(brief: string): DraftedScope {
  const text = brief.toLowerCase();
  const clientName = extractClientName(brief);
  const hintedExclusions = extractHintedExclusions(brief);

  if (/\b(brand|logo|identity|typography|packaging|style\s*guide|guidelines)\b/.test(text)) {
    const budget = extractBudget(brief) ?? 9500;
    return {
      title: "Brand Identity & Visual System",
      clientName,
      summary:
        "Establish a cohesive visual identity system—covering discovery, logo marks, color/typography standards, and production-ready brand guidelines—built to scale across digital and print touchpoints.",
      deliverables: [
        {
          title: "Brand discovery & positioning brief",
          description: "Stakeholder kickoff session and consolidated visual direction deck.",
        },
        {
          title: "Primary & secondary logo suite",
          description: "Wordmark, icon mark, and responsive lockups exported in SVG, PNG, and EPS.",
        },
        {
          title: "Color palette & typography hierarchy",
          description: "Accessible web and print pairings with contrast ratios and usage specs.",
        },
        {
          title: "Brand guidelines document",
          description: "Comprehensive PDF & editable Figma guide covering spacing, clearspace, and do/don't rules.",
        },
        {
          title: "Two structured revision rounds",
          description: "Consolidated feedback cycles on the chosen identity direction.",
        },
      ],
      outOfScope: [
        ...hintedExclusions,
        {
          title: "Website design or frontend development",
          description: "Quoted separately once visual identity is signed off.",
        },
        {
          title: "Print production, packaging dielines, or vendor management",
          description: "Physical packaging artwork and press checks require a change order.",
        },
        {
          title: "Custom photography, 3D renders, or video production",
          description: "Client supplies existing photography or commissions separately.",
        },
        {
          title: "Trademark filing or legal clearance",
          description: "Legal clearance remains the client's responsibility.",
        },
      ].slice(0, 6),
      milestones: splitMilestones(budget),
    };
  }

  if (/\b(app|saas|mvp|dashboard|portal|mobile|ios|android|backend|api|auth|stripe)\b/.test(text)) {
    const budget = extractBudget(brief) ?? 18000;
    return {
      title: "Product MVP Design & Engineering Sprint",
      clientName,
      summary:
        "Design and ship a production-ready v1 web application with clean authentication, core workflows, database persistence, and deployment hand-off—strictly scoped to launch-critical features.",
      deliverables: [
        {
          title: "Product architecture & clickable wireframes",
          description: "Core user flows, data model specification, and interactive review prototype.",
        },
        {
          title: "UI component system & responsive screens",
          description: "Desktop and mobile layouts using accessible, consistent interface primitives.",
        },
        {
          title: "Authentication, database & core API build",
          description: "Secure user sessions, role-based access rules, and validated server endpoints.",
        },
        {
          title: "Staging deployment & QA walkthrough",
          description: "End-to-end verification across core user journeys before production launch.",
        },
        {
          title: "14-day post-launch stabilization window",
          description: "Defect fixes strictly tied to delivered v1 specifications.",
        },
      ],
      outOfScope: [
        ...hintedExclusions,
        {
          title: "Native iOS / Android app store builds",
          description: "This scope covers responsive web only unless added via change order.",
        },
        {
          title: "Third-party ERP or custom legacy integrations",
          description: "Unlisted external APIs will be scoped and priced separately.",
        },
        {
          title: "Ongoing DevOps, feature iteration, or SLA retainers",
          description: "Post-window enhancements are handled via monthly retainer or change order.",
        },
        {
          title: "Paid marketing analytics or A/B experimentation setup",
          description: "Excluded from engineering MVP delivery.",
        },
      ].slice(0, 6),
      milestones: splitMilestones(budget),
    };
  }

  if (/\b(website|redesign|landing|webflow|next\.?js|cms|seo|marketing\s*site|shopify|store)\b/.test(text)) {
    const budget = extractBudget(brief) ?? 12500;
    return {
      title: "Marketing Website Redesign & Launch",
      clientName,
      summary:
        "Redesign and build a fast, conversion-focused marketing website with clear information architecture, responsive UI, CMS-editable pages, and clean technical SEO foundations.",
      deliverables: [
        {
          title: "Sitemap & conversion UX wireframes",
          description: "Page hierarchy and low-fidelity layouts for key landing and product templates.",
        },
        {
          title: "High-fidelity responsive UI design",
          description: "Desktop and mobile page designs with reusable design tokens in Figma.",
        },
        {
          title: "Production frontend & CMS implementation",
          description: "Fast, accessible build with editable content sections for your team.",
        },
        {
          title: "Technical SEO, metadata & analytics setup",
          description: "OpenGraph tags, XML sitemap, 301 redirect map, and conversion tracking.",
        },
        {
          title: "Pre-launch QA & 30-day bug warranty",
          description: "Cross-browser testing and defect fixes for 30 days following launch.",
        },
      ],
      outOfScope: [
        ...hintedExclusions,
        {
          title: "Long-form copywriting or brand photography",
          description: "Final approved copy and visual assets are provided by the client.",
        },
        {
          title: "Custom customer portal or authenticated web app flows",
          description: "Gated application features require a separate engineering scope.",
        },
        {
          title: "Paid ad campaign management or ongoing SEO retainers",
          description: "Post-launch growth campaigns are outside this project.",
        },
        {
          title: "Content migration beyond 15 legacy pages",
          description: "Additional pages can be added via change order.",
        },
      ].slice(0, 6),
      milestones: splitMilestones(budget),
    };
  }

  const budget = extractBudget(brief) ?? 8500;
  return {
    title: "Scoped Consulting & Delivery Engagement",
    clientName,
    summary:
      "Structured delivery engagement covering discovery, execution of the core project deliverables below, milestone reviews, and documented hand-off.",
    deliverables: [
      {
        title: "Kickoff alignment & implementation plan",
        description: "Confirm goals, success metrics, timeline, and stakeholder review cadence.",
      },
      {
        title: "Core strategy & primary asset creation",
        description: "Primary project deliverables tailored to the goals outlined in the brief.",
      },
      {
        title: "Two consolidated review & refinement rounds",
        description: "Structured feedback checkpoints before final sign-off.",
      },
      {
        title: "Final hand-off package & documentation",
        description: "Organized source files, usage notes, and team walkthrough.",
      },
    ],
    outOfScope: [
      ...hintedExclusions,
      {
        title: "Unlisted features or Phase 2 expansion requests",
        description: "Any new work added after approval requires a priced change order.",
      },
      {
        title: "Third-party software licensing or hosting fees",
        description: "Paid directly by the client under their own accounts.",
      },
      {
        title: "Ongoing maintenance after final hand-off",
        description: "Available separately on a monthly support retainer.",
      },
    ].slice(0, 6),
    milestones: splitMilestones(budget),
  };
}
