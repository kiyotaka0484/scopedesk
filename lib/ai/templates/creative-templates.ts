import { pluralize } from "@/lib/format";
import type { DraftedScope } from "@/lib/validations";

import {
  build403030Milestones,
  mergeExclusions,
  type DraftTemplateContext,
} from "@/lib/ai/brief-parser";

export function buildBrandingDraft(ctx: DraftTemplateContext): DraftedScope {
  const { brief, nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const budget = signals.budget ?? 9500;
  const title = /\brefresh|rebrand\b/i.test(brief)
    ? "Brand Identity Refresh & Logo System"
    : "Brand Identity & Visual System";

  const deliverables = [
    {
      title: "Brand discovery & creative direction",
      description: "Kickoff alignment session, positioning summary, and visual moodboard direction.",
    },
    {
      title: "Primary & secondary logo suite",
      description:
        "Primary wordmark, secondary lockup, and icon mark delivered in SVG, PNG, and vector formats.",
    },
    {
      title: "Color palette & typography system",
      description: "Accessible brand color pairings, font hierarchy, and digital/print specifications.",
    },
    {
      title: "Brand guidelines book",
      description:
        "Clear usage standards, spacing rules, and visual do/don't examples in PDF and editable format.",
    },
    {
      title: "Two structured revision rounds",
      description: "Consolidated refinement rounds on the selected identity concept.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: "Website design & frontend development",
      description: "Web implementation is quoted separately after brand sign-off.",
    },
    {
      title: "Packaging dielines & print vendor production",
      description: "Physical packaging artwork and press checks require a separate change order.",
    },
    {
      title: "Custom photography, illustration, or video shoots",
      description: "Original media shoots are outside this visual identity scope.",
    },
    {
      title: "Trademark registration & legal clearance",
      description: "Legal filings and trademark checks remain the client's responsibility.",
    },
  ]);

  return {
    title,
    clientName: signals.clientName,
    summary: `Craft a cohesive brand identity system—spanning discovery, logo marks, color/typography standards, and production-ready guidelines${timelinePhrase}—ready for rollout across client touchpoints.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}

export function buildMarketingSeoDraft(ctx: DraftTemplateContext): DraftedScope {
  const { brief, nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const budget = signals.budget ?? 6500;
  const title = /\bads|ppc|campaign\b/i.test(brief)
    ? "SEO & Performance Marketing Campaign"
    : "Technical SEO & Organic Growth Sprint";

  const deliverables = [
    {
      title: "Technical SEO & analytics audit",
      description:
        "Crawl health review, Core Web Vitals findings, and prioritized technical fix checklist.",
    },
    {
      title: "Keyword research & search intent map",
      description: "Competitor gap analysis and target keyword clusters mapped to commercial pages.",
    },
    {
      title: "On-page optimization & conversion tracking",
      description:
        "Optimized metadata, heading hierarchy, internal links, and verified goal tracking.",
    },
    {
      title: "Campaign setup & performance reporting dashboard",
      description:
        "Structured reporting summary with KPI benchmarks and 90-day prioritized growth roadmap.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: "Direct ad media spend & platform fees",
      description: "Advertising budgets are billed directly to the client's ad accounts.",
    },
    {
      title: "Full website redesign or theme rebuild",
      description: "Major design or layout overhauls are scoped separately.",
    },
    {
      title: "Long-form editorial writing beyond agreed optimizations",
      description: "Net-new blog series and whitepapers require a separate content scope.",
    },
    {
      title: "Guaranteed search ranking positions",
      description:
        "Search engine algorithms are external; work covers best-practice execution and reporting.",
    },
  ]);

  return {
    title,
    clientName: signals.clientName,
    summary: `Execute a focused SEO and growth marketing sprint${timelinePhrase} covering technical diagnostics, search intent targeting, conversion tracking, and measurable campaign setup.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}

export function buildVideoDraft(ctx: DraftTemplateContext): DraftedScope {
  const { nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const videos = signals.counts.videos;
  const videoLabel = videos ? pluralize(videos, "video") : "flagship video package";
  const budget = signals.budget ?? (videos ? Math.max(4000, videos * 2500) : 7500);
  const title = videos
    ? `Video Production & Editing (${pluralize(videos, "Video")})`
    : "Brand & Product Video Production";

  const deliverables = [
    {
      title: `Creative concept, script & storyboard (${videoLabel})`,
      description: `Narrative outline, script drafts, and visual shot/motion storyboard for ${videoLabel}.`,
    },
    {
      title: `Production & motion asset assembly (${videoLabel})`,
      description: `Primary footage capture or screen/motion graphics production for ${videoLabel}.`,
    },
    {
      title: "Editing, color grading & licensed audio mix",
      description:
        "Pacing cut, color polish, licensed background music, and balanced voiceover/sound mix.",
    },
    {
      title: "Final master exports & social cutdowns",
      description: "Web-ready 16:9 and vertical exports with two consolidated revision rounds.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: "Additional shoot days or reshoots after storyboard sign-off",
      description: "Extra production days and script pivots require a paid change order.",
    },
    {
      title: "Travel expenses, studio rentals, or paid casting talent",
      description: "Third-party location and talent fees are passed through or billed separately.",
    },
    {
      title: "Raw project files & unedited source footage hand-off",
      description: "Master deliverables are included; raw project archive transfer is quoted separately.",
    },
    {
      title: "Paid video ad distribution & media buying",
      description: "Ad placement and channel management are excluded.",
    },
  ]);

  return {
    title,
    clientName: signals.clientName,
    summary: `Concept, produce, and deliver ${videoLabel}${timelinePhrase}, from approved storyboard through final mastered exports with clear revision boundaries.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}

export function buildCopywritingDraft(ctx: DraftTemplateContext): DraftedScope {
  const { nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const pages = signals.counts.pages;
  const pieces = signals.counts.pieces;
  const countText = pages
    ? pluralize(pages, "page")
    : pieces
      ? pluralize(pieces, "content piece")
      : "core conversion assets";
  const budget = signals.budget ?? 4500;
  const title = pages
    ? `Conversion Copywriting (${pluralize(pages, "Page")})`
    : pieces
      ? `Copywriting & Content Package (${pluralize(pieces, "Piece")})`
      : "Conversion Copywriting & Brand Messaging";

  const deliverables = [
    {
      title: "Messaging discovery & voice-of-customer research",
      description: "Stakeholder interview, positioning pillars, and tone-of-voice alignment.",
    },
    {
      title: `Messaging hierarchy & outline (${countText})`,
      description: `Structured section-by-section wireframe copy blueprint for ${countText}.`,
    },
    {
      title: `Full copywriting drafts (${countText})`,
      description: `Conversion-focused headlines, body copy, and calls to action for ${countText}.`,
    },
    {
      title: "Two revision rounds & final proofread delivery",
      description: "Two consolidated editing cycles with clean Google Docs / hand-off files.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: "Visual design, page layout, or CMS publishing",
      description: "Design and implementation of pages are handled separately.",
    },
    {
      title: "Additional pages or extra email campaigns beyond scope",
      description: "New deliverables outside the agreed count require a change order.",
    },
    {
      title: "Ongoing monthly blog or social media management",
      description: "Recurring content retainers are quoted separately.",
    },
    {
      title: "Legal, regulatory, or medical compliance review",
      description: "Final compliance sign-off remains with the client's legal team.",
    },
  ]);

  return {
    title,
    clientName: signals.clientName,
    summary: `Develop clear, high-converting messaging and copy across ${countText}${timelinePhrase}, grounded in positioning research and delivered with two structured review cycles.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}

export function buildGenericDraft(ctx: DraftTemplateContext): DraftedScope {
  const { nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const budget = signals.budget ?? 8500;

  const deliverables = [
    {
      title: "Kickoff alignment & delivery roadmap",
      description: "Confirm goals, key deliverables, review cadence, and acceptance criteria.",
    },
    {
      title: "Primary execution & deliverable production",
      description: "Core project work produced against the agreed objectives and timeline.",
    },
    ...(signals.mentionsBackendTech
      ? [
          {
            title: "Technical implementation & integration",
            description:
              "Requested system, data, and endpoint work explicitly described in the brief.",
          },
        ]
      : []),
    {
      title: "Two consolidated review & refinement rounds",
      description: "Structured feedback checkpoints before final approval.",
    },
    {
      title: "Final hand-off package & documentation",
      description: "Organized deliverables, usage notes, and team walkthrough.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: "Unlisted features or Phase 2 expansion requests",
      description: "New work introduced after approval requires a priced change order.",
    },
    {
      title: "Third-party software subscriptions & hosting fees",
      description: "External tools and hosting accounts remain billed directly to the client.",
    },
    {
      title: "Ongoing support or retainers after hand-off",
      description: "Post-delivery support is available via a separate monthly retainer.",
    },
  ]);

  return {
    title: "Scoped Consulting & Delivery Engagement",
    clientName: signals.clientName,
    summary: `Structured delivery engagement${timelinePhrase} covering kickoff alignment, core deliverable execution, two review checkpoints, and documented hand-off.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}
