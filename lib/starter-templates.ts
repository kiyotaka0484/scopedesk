import type { DraftedScope } from "@/lib/validations";

export type StarterTemplateId = "website" | "branding" | "app_mvp";

export type StarterTemplate = {
  id: StarterTemplateId;
  label: string;
  tagline: string;
  suggestedTotal: number;
  build: () => Omit<DraftedScope, "clientName">;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function dueInDays(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
}

export const STARTER_TEMPLATES: readonly StarterTemplate[] = [
  {
    id: "website",
    label: "Website",
    tagline: "6-page redesign, CMS & launch QA",
    suggestedTotal: 12000,
    build: () => ({
      title: "Marketing Website Design & Build (6 Pages)",
      summary:
        "Design and build a fast, conversion-focused 6-page marketing website with editable CMS blocks, responsive QA, and clear scope boundaries.",
      deliverables: [
        {
          title: "UX sitemap & wireframes (6 pages)",
          description: "Information architecture and conversion wireframes for 6 core templates.",
        },
        {
          title: "Responsive UI design in Figma",
          description: "Desktop and mobile visual design with reusable typography and spacing tokens.",
        },
        {
          title: "Production frontend & CMS build",
          description: "Accessible responsive implementation with editable content blocks.",
        },
        {
          title: "On-page SEO, redirects & 14-day launch support",
          description: "Metadata, social tags, launch checklist, and two weeks of bug fixes.",
        },
      ],
      outOfScope: [
        {
          title: "Additional pages beyond the 6 agreed templates",
          description: "Extra pages or templates are quoted via a paid change order.",
        },
        {
          title: "Copywriting & custom brand photography",
          description: "Final copy and imagery are supplied by the client prior to build.",
        },
        {
          title: "Paid advertising & ongoing monthly retainers",
          description: "Post-launch marketing and retainers are excluded from this fixed scope.",
        },
      ],
      milestones: [
        { title: "Kickoff deposit (40%)", amount: 4800, dueDate: dueInDays(3) },
        { title: "Design sign-off (30%)", amount: 3600, dueDate: dueInDays(21) },
        { title: "Launch & hand-off (30%)", amount: 3600, dueDate: dueInDays(42) },
      ],
    }),
  },
  {
    id: "branding",
    label: "Branding",
    tagline: "Logo suite, palette, type & guidelines",
    suggestedTotal: 9500,
    build: () => ({
      title: "Brand Identity & Visual System",
      summary:
        "Develop a cohesive brand identity system—spanning discovery, primary and secondary logos, color and typography standards, and a reusable guidelines book.",
      deliverables: [
        {
          title: "Brand discovery & visual direction",
          description: "Kickoff workshop, positioning summary, and moodboard alignment.",
        },
        {
          title: "Primary & secondary logo suite",
          description: "Wordmark, stacked lockup, and icon mark exported in SVG, PNG, and vector files.",
        },
        {
          title: "Color palette & typography system",
          description: "Accessible brand color tokens and digital/print font hierarchy.",
        },
        {
          title: "Brand guidelines book (PDF + Figma)",
          description: "Clear usage rules, spacing standards, and two structured revision rounds.",
        },
      ],
      outOfScope: [
        {
          title: "Website design & frontend development",
          description: "Web implementation is quoted separately after brand sign-off.",
        },
        {
          title: "Packaging dielines & print vendor management",
          description: "Physical packaging artwork and press checks require a change order.",
        },
        {
          title: "Trademark filings & legal clearance",
          description: "Legal checks and trademark registration remain the client's responsibility.",
        },
      ],
      milestones: [
        { title: "Kickoff deposit (40%)", amount: 3800, dueDate: dueInDays(3) },
        { title: "Identity concept approval (30%)", amount: 2850, dueDate: dueInDays(18) },
        { title: "Final brand kit hand-off (30%)", amount: 2850, dueDate: dueInDays(35) },
      ],
    }),
  },
  {
    id: "app_mvp",
    label: "App MVP",
    tagline: "Core user flows, UI kit & v1 build",
    suggestedTotal: 18000,
    build: () => ({
      title: "Product App MVP Design & Build",
      summary:
        "Design, build, and launch a focused v1 application covering core user flows, responsive UI components, and QA—strictly scoped to ship on time.",
      deliverables: [
        {
          title: "Product architecture & clickable prototype",
          description: "Core user journeys, screen inventory, and interactive flow validation.",
        },
        {
          title: "Design system & screen UI specifications",
          description: "Reusable UI components and key responsive screens ready for engineering.",
        },
        {
          title: "Core v1 application implementation",
          description: "Working production screens, validation, and data flows for agreed MVP scope.",
        },
        {
          title: "End-to-end QA, deployment & hand-off",
          description: "Staging verification, production launch, and technical walkthrough.",
        },
      ],
      outOfScope: [
        {
          title: "Phase 2 features & extra screens beyond MVP spec",
          description: "Additional modules or roles are priced separately via change order.",
        },
        {
          title: "Unlisted third-party enterprise integrations",
          description: "External ERP/CRM connectors outside the MVP spec are excluded.",
        },
        {
          title: "Post-launch retainers & ongoing DevOps SLA",
          description: "Ongoing feature iterations and support are billed under a separate retainer.",
        },
      ],
      milestones: [
        { title: "Kickoff deposit (40%)", amount: 7200, dueDate: dueInDays(3) },
        { title: "Prototype & core build milestone (30%)", amount: 5400, dueDate: dueInDays(28) },
        { title: "Production launch & hand-off (30%)", amount: 5400, dueDate: dueInDays(56) },
      ],
    }),
  },
];
