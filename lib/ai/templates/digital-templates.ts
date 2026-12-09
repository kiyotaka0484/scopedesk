import { pluralize } from "@/lib/format";
import type { DraftedScope } from "@/lib/validations";

import {
  build403030Milestones,
  mergeExclusions,
  type DraftTemplateContext,
} from "@/lib/ai/brief-parser";

export function buildWebsiteDraft(ctx: DraftTemplateContext): DraftedScope {
  const { brief, nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const pages = signals.counts.pages;
  const pageLabel = pages ? pluralize(pages, "page") : "core marketing pages";
  const budget = signals.budget ?? (pages ? Math.max(4500, pages * 1800) : 12000);
  const isRedesign = /\bredesign|refresh|rebuild\b/i.test(brief);
  const baseTitle = isRedesign ? "Website Redesign" : "Marketing Website Design & Build";
  const title = pages ? `${baseTitle} (${pluralize(pages, "Page")})` : baseTitle;

  const deliverables = [
    {
      title: `UX sitemap & wireframes (${pageLabel})`,
      description: `Information architecture, conversion hierarchy, and wireframes covering ${pageLabel}.`,
    },
    {
      title: `Responsive UI design (${pageLabel})`,
      description: `High-fidelity desktop and mobile Figma designs with reusable typography and spacing tokens for ${pageLabel}.`,
    },
    {
      title: `Production frontend build (${pageLabel})`,
      description: `Fast, accessible implementation of ${pageLabel} with editable content blocks and responsive QA.`,
    },
    {
      title: "On-page SEO & launch readiness",
      description:
        "Page metadata, social sharing tags, clean URL redirects, and launch verification.",
    },
    ...(signals.mentionsBackendTech
      ? [
          {
            title: "Backend & integration wiring",
            description:
              "Configured endpoints, persistence, and account flows explicitly requested in the brief.",
          },
        ]
      : []),
    {
      title: "Two revision rounds & 14-day launch support",
      description: "Two consolidated feedback cycles plus bug fixes for 14 days post-launch.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: pages
        ? `Additional pages beyond ${pages} pages`
        : "Additional pages beyond agreed sitemap",
      description: "Extra templates or net-new pages are quoted via a paid change order.",
    },
    {
      title: "Long-form copywriting & brand photography",
      description: "Final copy and imagery are supplied by the client prior to build.",
    },
    {
      title: "Paid advertising & ongoing marketing retainers",
      description: "Post-launch ad campaigns and monthly growth work are excluded.",
    },
    {
      title: "Ongoing maintenance after the launch support window",
      description: "Continued updates and feature requests are billed via retainer or change order.",
    },
  ]);

  return {
    title,
    clientName: signals.clientName,
    summary: `${isRedesign ? "Redesign and rebuild" : "Design and launch"} a modern, conversion-focused website covering ${pageLabel}${timelinePhrase}, with clear scope boundaries and structured review milestones.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}

export function buildMobileAppDraft(ctx: DraftTemplateContext): DraftedScope {
  const { nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const screens = signals.counts.screens;
  const screenLabel = screens ? pluralize(screens, "screen") : "core mobile screens";
  const budget = signals.budget ?? (screens ? Math.max(12000, screens * 1400) : 18000);
  const title = screens
    ? `Mobile App Design & Build (${pluralize(screens, "Screen")})`
    : "Mobile App Design & Build";

  const deliverables = [
    {
      title: `User flows & interactive prototype (${screenLabel})`,
      description: `Core navigation architecture and clickable prototype covering ${screenLabel}.`,
    },
    {
      title: `Mobile UI kit & screen designs (${screenLabel})`,
      description: `iOS and Android-ready responsive layouts and reusable component specifications for ${screenLabel}.`,
    },
    {
      title: `Mobile application implementation (${screenLabel})`,
      description: `Production app screens, state handling, and device testing across ${screenLabel}.`,
    },
    ...(signals.mentionsBackendTech
      ? [
          {
            title: "Authentication, database & API integration",
            description:
              "User sign-in, persistent data storage, and connected backend endpoints specified in the brief.",
          },
        ]
      : []),
    {
      title: "Store build packaging & QA walkthrough",
      description: "TestFlight / internal test build verification and launch readiness checklist.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: screens
        ? `Additional screens beyond ${screens} screens`
        : "Additional screens outside the approved user flows",
      description: "Net-new feature modules or screens are priced separately via change order.",
    },
    {
      title: "Third-party enterprise integrations not listed above",
      description: "Unlisted external systems require a scoped change order.",
    },
    {
      title: "App Store marketing graphics & paid user acquisition",
      description: "Launch ads, ASO campaigns, and promo trailers are excluded.",
    },
    {
      title: "Ongoing OS maintenance & post-launch retainers",
      description: "Future iOS/Android OS updates and feature releases are handled via retainer.",
    },
  ]);

  return {
    title,
    clientName: signals.clientName,
    summary: `Design, build, and test a focused mobile application covering ${screenLabel}${timelinePhrase}, keeping v1 strictly scoped to launch-ready journeys.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}

export function buildEcommerceDraft(ctx: DraftTemplateContext): DraftedScope {
  const { brief, nowMs, signals, mappedExclusions, timelinePhrase } = ctx;
  const products = signals.counts.products;
  const pages = signals.counts.pages;
  const budget = signals.budget ?? 15000;
  const isShopify = /\bshopify\b/i.test(brief);
  const title = isShopify
    ? "Shopify E-Commerce Store Build"
    : "E-Commerce Storefront Design & Launch";
  const catalogNote = products
    ? `Catalog configuration and import for up to ${products} products.`
    : "Core collection templates, product detail layout, and initial catalog setup (up to 30 products).";

  const deliverables = [
    {
      title: "Storefront UX & merchandising architecture",
      description: pages
        ? `Collection hierarchy, navigation, and conversion wireframes across ${pages} key templates.`
        : "Collection hierarchy, category navigation, and conversion-focused storefront wireframes.",
    },
    {
      title: "Responsive storefront UI & theme customization",
      description:
        "Desktop and mobile templates for home, collections, product pages, cart drawer, and checkout styling.",
    },
    {
      title: "Catalog, shipping & checkout setup",
      description: catalogNote,
    },
    ...(signals.mentionsBackendTech
      ? [
          {
            title: "Custom backend & integration setup",
            description:
              "Requested API/data sync and customer account workflows outlined in the brief.",
          },
        ]
      : []),
    {
      title: "Pre-launch QA, order test & team hand-off",
      description:
        "End-to-end test orders, mobile verification, and training walkthrough for store staff.",
    },
  ];

  const outOfScope = mergeExclusions(mappedExclusions, [
    {
      title: products
        ? `Manual catalog entry beyond ${products} products`
        : "Bulk catalog entry beyond 30 products",
      description: "Additional product uploads and copy cleanup are quoted via change order.",
    },
    {
      title: "Custom ERP, warehouse, or fulfillment software builds",
      description: "Complex inventory middleware integrations require a separate engineering scope.",
    },
    {
      title: "Product photography & studio retouching",
      description: "High-resolution product images are provided by the client.",
    },
    {
      title: "Paid ads & ongoing email marketing retainers",
      description: "Post-launch acquisition campaigns are excluded from store delivery.",
    },
  ]);

  return {
    title,
    clientName: signals.clientName,
    summary: `Design and launch a conversion-ready ${isShopify ? "Shopify " : ""}e-commerce storefront${timelinePhrase} with streamlined browsing, mobile checkout polish, and clear launch boundaries.`,
    deliverables,
    outOfScope,
    milestones: build403030Milestones(budget, signals.deadline, nowMs),
  };
}
