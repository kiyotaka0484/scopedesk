import { roundCurrency } from "@/lib/projects";
import type { DraftedScope } from "@/lib/validations";

export type ProjectIntent =
  | "website"
  | "branding"
  | "mobile_app"
  | "marketing_seo"
  | "video"
  | "copywriting"
  | "ecommerce"
  | "generic";

export type ExtractedCounts = {
  pages: number | null;
  screens: number | null;
  videos: number | null;
  products: number | null;
  pieces: number | null;
};

export type ExtractedDeadline = {
  totalDays: number;
  label: string;
  finalDueDate: string;
};

export type ParsedBriefSignals = {
  intent: ProjectIntent;
  clientName: string;
  budget: number | null;
  counts: ExtractedCounts;
  deadline: ExtractedDeadline | null;
  mentionsBackendTech: boolean;
  exclusionThemes: string[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

function formatIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function datePlusDays(nowMs: number, days: number): string {
  return formatIsoDate(nowMs + Math.max(1, Math.round(days)) * DAY_MS);
}

/**
 * Classifies a brief into one of 8 agency project intents using weighted
 * deterministic keyword scoring so multi-topic briefs resolve to the primary
 * engagement type rather than an accidental keyword hit.
 */
export function classifyProjectIntent(brief: string): ProjectIntent {
  const text = brief.toLowerCase();

  const rules: Record<Exclude<ProjectIntent, "generic">, Array<[RegExp, number]>> = {
    ecommerce: [
      [/\b(e-?commerce|online\s+store|storefront|shopify|woocommerce|magento|bigcommerce)\b/g, 5],
      [/\b(product\s+catalog|shopping\s+cart|checkout\s+flow|merch\s+store|skus?|collections?\s+page)\b/g, 3],
      [/\b(store|shop)\b/g, 1],
    ],
    mobile_app: [
      [/\b(mobile\s+app|ios\s+app|android\s+app|react\s+native|flutter|app\s+store|play\s+store)\b/g, 6],
      [/\b(ios|android|swift|kotlin|mobile\s+mvp|mobile\s+experience)\b/g, 4],
      [/\b(\d+\s*[- ]?screens?|app\s+screens?)\b/g, 3],
      [/\b(mobile)\b/g, 1],
    ],
    branding: [
      [/\b(brand\s+identity|visual\s+identity|brand\s+refresh|rebrand|logo\s+suite|logo\s+design|brand\s+guidelines|style\s*guide)\b/g, 5],
      [/\b(branding|logo|wordmark|logotype|color\s+palette|typography\s+system|brand\s+book)\b/g, 3],
      [/\b(brand)\b/g, 1],
    ],
    video: [
      [/\b(explainer\s+video|promo\s+video|brand\s+video|product\s+video|commercial\s+shoot|video\s+production|motion\s+graphics)\b/g, 6],
      [/\b(video\s+editing|videography|animation|youtube\s+videos?|promo\s+film|reels?|sizzle\s+reel)\b/g, 4],
      [/\b(video|filming|footage|storyboard)\b/g, 2],
    ],
    copywriting: [
      [/\b(copywriting|website\s+copy|landing\s+page\s+copy|sales\s+copy|email\s+sequence|brand\s+messaging|tone\s+of\s+voice)\b/g, 6],
      [/\b(blog\s+posts?|case\s+studies|whitepaper|newsletter\s+copy|editorial\s+calendar|scriptwriting)\b/g, 4],
      [/\b(copywriter|messaging|articles?)\b/g, 2],
    ],
    marketing_seo: [
      [/\b(seo\s+audit|seo\s+campaign|technical\s+seo|paid\s+ads|google\s+ads|meta\s+ads|facebook\s+ads|ppc|growth\s+marketing|marketing\s+campaign|lead\s+generation)\b/g, 5],
      [/\b(search\s+engine\s+optimization|organic\s+traffic|backlinks?|keyword\s+research|social\s+media\s+management|cro|conversion\s+rate|ad\s+campaigns?)\b/g, 3],
      [/\b(seo|sem|marketing\s+funnel)\b/g, 2],
    ],
    website: [
      [/\b(website\s+redesign|web\s+redesign|marketing\s+website|company\s+website|website\s+build|web\s+design|landing\s+page|marketing\s+site|microsite)\b/g, 6],
      [/\b(webflow|framer|wordpress|next\.?js|headless\s+cms|cms\s+website|homepage\s+redesign)\b/g, 4],
      [/\b(\d+\s*[- ]?pages?|website|redesign|site\s+refresh|web\s+pages?)\b/g, 3],
    ],
  };

  let bestIntent: ProjectIntent = "generic";
  let bestScore = 0;

  for (const [intent, patterns] of Object.entries(rules) as Array<
    [Exclude<ProjectIntent, "generic">, Array<[RegExp, number]>]
  >) {
    let score = 0;
    for (const [regex, weight] of patterns) {
      const matches = text.match(regex);
      if (matches) {
        score += weight * Math.min(matches.length, 2);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  }

  return bestScore >= 2 ? bestIntent : "generic";
}

/**
 * Extracts a numeric budget from varied human formats:
 * - "$18k", "€12.5k", "18k USD"
 * - "18,000 USD", "25000 EUR", "$18,500", "£6,000"
 * - "BDT 1.5 lakh", "2.5 lakhs", "INR 3 lakh"
 * - "budget of 15,000", "around 10,000"
 */
export function extractBudget(brief: string): number | null {
  // 1. South Asian lakh / crore notation (e.g. "BDT 1.5 lakh", "2 lakh", "₹3.5 lakhs")
  const lakhMatch = brief.match(
    /(?:BDT|INR|PKR|NPR|৳|₹|Rs\.?)?\s*(\d+(?:\.\d+)?)\s*lakhs?\b/i,
  );
  if (lakhMatch) {
    const num = Number(lakhMatch[1]) * 100_000;
    if (Number.isFinite(num) && num >= 100 && num <= 99_999_999) {
      return roundCurrency(num);
    }
  }

  const croreMatch = brief.match(
    /(?:BDT|INR|PKR|NPR|৳|₹|Rs\.?)?\s*(\d+(?:\.\d+)?)\s*crores?\b/i,
  );
  if (croreMatch) {
    const num = Number(croreMatch[1]) * 10_000_000;
    if (Number.isFinite(num) && num >= 100 && num <= 99_999_999) {
      return roundCurrency(num);
    }
  }

  // 2. "k" / "thousand" shorthand (e.g. "$18k", "18k", "12.5k USD", "$18.5K")
  const kMatch = brief.match(
    /(?:[$€£৳₹]|USD|EUR|GBP|CAD|AUD|NZD|CHF|BDT)?\s*(\d+(?:\.\d+)?)\s*(?:k|thousand)\b/i,
  );
  if (kMatch) {
    const num = Number(kMatch[1]) * 1000;
    if (Number.isFinite(num) && num >= 100 && num <= 99_999_999) {
      return roundCurrency(num);
    }
  }

  // 3. Number followed by currency code (e.g. "18,000 USD", "15000 EUR", "150,000 BDT")
  const suffixCurrencyMatch = brief.match(
    /\b(\d{1,3}(?:,\d{3})+|\d{3,8})(?:\.(\d{1,2}))?\s*(?:USD|EUR|GBP|CAD|AUD|NZD|CHF|BDT|INR)\b/i,
  );
  if (suffixCurrencyMatch) {
    const raw = `${suffixCurrencyMatch[1].replace(/,/g, "")}${suffixCurrencyMatch[2] ? `.${suffixCurrencyMatch[2]}` : ""}`;
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 100 && num <= 99_999_999) {
      return roundCurrency(num);
    }
  }

  // 4. Currency symbol/code or explicit budget cue before number (e.g. "$18,000", "BDT 150,000", "budget: 12,500")
  const prefixMatch = brief.match(
    /(?:[$€£৳₹]|(?:USD|EUR|GBP|CAD|AUD|NZD|CHF|BDT|INR)\s+|(?:budget|fee|price|spend)(?:\s+(?:is|of|around|about))?\s*[:~-]?\s*|~|around\s+|about\s+)(\d{1,3}(?:,\d{3})+|\d{3,8})(?:\.(\d{1,2}))?\b/i,
  );
  if (prefixMatch) {
    const raw = `${prefixMatch[1].replace(/,/g, "")}${prefixMatch[2] ? `.${prefixMatch[2]}` : ""}`;
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 100 && num <= 99_999_999) {
      return roundCurrency(num);
    }
  }

  return null;
}

export function extractCounts(brief: string): ExtractedCounts {
  const readCount = (regex: RegExp, min: number, max: number) => {
    const m = brief.match(regex);
    if (!m) return null;
    const n = Number.parseInt(m[1], 10);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };

  return {
    pages: readCount(
      /\b(?:~|about\s+|around\s+|up\s+to\s+)?(\d{1,3})\s*[- ]?(?:(?:web|landing|marketing|key|core|template|custom)\s+){0,2}pages?\b/i,
      1,
      200,
    ),
    screens: readCount(
      /\b(?:~|about\s+|around\s+|up\s+to\s+)?(\d{1,3})\s*[- ]?(?:(?:app|mobile|ui|key|core)\s+){0,2}screens?\b/i,
      1,
      200,
    ),
    videos: readCount(
      /\b(?:~|about\s+|around\s+)?(\d{1,2})\s*[- ]?(?:(?:promo|explainer|product|brand|short|marketing|animated|demo)\s+){0,2}(?:videos?|reels?|spots?)\b/i,
      1,
      50,
    ),
    products: readCount(
      /\b(?:~|about\s+|around\s+|up\s+to\s+)?(\d{1,5})\s*[- ]?(?:products?|skus?|items?)\b/i,
      1,
      10000,
    ),
    pieces: readCount(
      /\b(?:~|about\s+|around\s+)?(\d{1,2})\s*[- ]?(?:blog\s+posts?|articles?|emails?|case\s+studies)\b/i,
      1,
      100,
    ),
  };
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

export function extractDeadline(brief: string, nowMs = Date.now()): ExtractedDeadline | null {
  // 1. Relative weeks / days / months (e.g. "in 6 weeks", "4-week sprint", "within 30 days", "2 months")
  const weekMatch = brief.match(/\b(\d{1,2})\s*[- ]?weeks?\b/i);
  if (weekMatch) {
    const weeks = Number.parseInt(weekMatch[1], 10);
    if (weeks >= 1 && weeks <= 52) {
      const totalDays = weeks * 7;
      return {
        totalDays,
        label: `${weeks} ${weeks === 1 ? "week" : "weeks"}`,
        finalDueDate: datePlusDays(nowMs, totalDays),
      };
    }
  }

  const monthDurMatch = brief.match(/\b(\d{1,2})\s*[- ]?months?\b/i);
  if (monthDurMatch) {
    const months = Number.parseInt(monthDurMatch[1], 10);
    if (months >= 1 && months <= 12) {
      const totalDays = months * 30;
      return {
        totalDays,
        label: `${months} ${months === 1 ? "month" : "months"}`,
        finalDueDate: datePlusDays(nowMs, totalDays),
      };
    }
  }

  const dayMatch = brief.match(/\b(?:in|within|deadline(?:\s+of)?)\s+(\d{1,3})\s*days?\b/i);
  if (dayMatch) {
    const days = Number.parseInt(dayMatch[1], 10);
    if (days >= 3 && days <= 365) {
      return {
        totalDays: days,
        label: `${days} days`,
        finalDueDate: datePlusDays(nowMs, days),
      };
    }
  }

  // 2. Explicit ISO date (e.g. "by 2027-02-15")
  const isoMatch = brief.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    const targetMs = Date.parse(`${isoMatch[1]}T12:00:00Z`);
    if (Number.isFinite(targetMs)) {
      const diffDays = Math.max(7, Math.min(365, Math.round((targetMs - nowMs) / DAY_MS)));
      return {
        totalDays: diffDays,
        label: isoMatch[1],
        finalDueDate: isoMatch[1],
      };
    }
  }

  // 3. Named calendar date (e.g. "by March 15", "launch May 1, 2027", "before Oct 20")
  const namedDateMatch = brief.match(
    /\b(?:by|before|launch(?:ing)?(?:\s+on)?|due|deadline(?:\s+is)?)\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i,
  );
  if (namedDateMatch) {
    const month = MONTH_INDEX[namedDateMatch[1].toLowerCase()];
    const day = Number.parseInt(namedDateMatch[2], 10);
    const nowDate = new Date(nowMs);
    let year = namedDateMatch[3] ? Number.parseInt(namedDateMatch[3], 10) : nowDate.getUTCFullYear();
    if (month !== undefined && day >= 1 && day <= 31) {
      let targetMs = Date.UTC(year, month, day, 12, 0, 0);
      if (!namedDateMatch[3] && targetMs < nowMs + 3 * DAY_MS) {
        year += 1;
        targetMs = Date.UTC(year, month, day, 12, 0, 0);
      }
      const diffDays = Math.max(7, Math.min(365, Math.round((targetMs - nowMs) / DAY_MS)));
      const iso = formatIsoDate(targetMs);
      return {
        totalDays: diffDays,
        label: `${namedDateMatch[1]} ${day}`,
        finalDueDate: iso,
      };
    }
  }

  return null;
}

const INVALID_CLIENT_WORDS = new Set([
  "website",
  "redesign",
  "branding",
  "marketing",
  "mobile",
  "video",
  "copywriting",
  "shopify",
  "store",
  "phase",
  "budget",
  "timeline",
  "deadline",
]);

function cleanExtractedName(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/[.,;:!?]+$/, "")
    .replace(/\s+/g, " ");
  if (cleaned.length < 2 || cleaned.length > 60) return null;
  if (INVALID_CLIENT_WORDS.has(cleaned.toLowerCase())) return null;
  return cleaned;
}

export function extractClientName(brief: string): string {
  const explicitLabel = brief.match(
    /(?:^|[\n,;])\s*(?:client|company|brand|organization|org|customer)\s*[:\-]\s*([A-Z][A-Za-z0-9&' -]{1,48}?(?:\s+(?:Co|Inc|Ltd|LLC)\.?)?)(?=\s*(?:[.,\n;]|$|\b(?:needs?|wants?|looking|website|redesign|budget|for\b)))/im,
  );
  if (explicitLabel?.[1]) {
    const candidate = cleanExtractedName(explicitLabel[1]);
    if (candidate) return candidate;
  }

  const introMatch = brief.match(
    /\b(?:we(?:'re| are)|i(?:'m| am))\s+(?:(?:with|at|from)\s+)?([A-Z][A-Za-z0-9&.' -]{1,42}?)(?=\s+(?:looking|needing|need|want|planning|hoping|to|for|about|on|and)\b|[.,;\n]|$)/i,
  );
  if (introMatch?.[1]) {
    const candidate = cleanExtractedName(introMatch[1]);
    if (candidate) return candidate;
  }

  const forEntityMatch = brief.match(
    /\bfor\s+([A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,3})(?=\s*(?:[,.;\n]|$|\b(?:around|with|by|in|on|to|at|budget)\b))/,
  );
  if (forEntityMatch?.[1]) {
    const candidate = cleanExtractedName(forEntityMatch[1]);
    if (candidate) return candidate;
  }

  const signOffMatch = brief.match(
    /(?:best|thanks|regards|cheers|sincerely),?\s*\n+\s*((?:Dr\.|Mr\.|Ms\.|Mrs\.)?\s*[A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,2})/i,
  );
  if (signOffMatch?.[1]) {
    const candidate = cleanExtractedName(signOffMatch[1]);
    if (candidate) return candidate;
  }

  return "Prospective Client";
}

type ExclusionTemplate = {
  id: string;
  pattern: RegExp;
  title: string;
  description: string;
};

const MAPPED_EXCLUSION_TEMPLATES: ExclusionTemplate[] = [
  {
    id: "paid_ads",
    pattern: /\b(paid\s+ads?|ad\s+spend|google\s+ads|meta\s+ads|ppc)\b/i,
    title: "Paid advertising & media buying",
    description: "Ad creative testing, media spend, and paid campaign management are excluded.",
  },
  {
    id: "packaging",
    pattern: /\b(packaging|dielines?|print\s+production|labels?)\b/i,
    title: "Packaging & print production artwork",
    description: "Physical packaging dielines, label sets, and press management require a change order.",
  },
  {
    id: "copywriting",
    pattern: /\b(copywriting|blog\s+writing|content\s+writing|long-form\s+copy)\b/i,
    title: "Long-form copywriting & editorial creation",
    description: "Final approved copy is supplied by the client unless added via change order.",
  },
  {
    id: "photography",
    pattern: /\b(photography|photo\s*shoot|video\s*shoot|custom\s+video|3d\s+renders?)\b/i,
    title: "Custom photography & video shoots",
    description: "On-location shoots, talent, and custom media production are quoted separately.",
  },
  {
    id: "portal",
    pattern: /\b(patient\s+portal|customer\s+portal|member\s+portal|ehr|erp)\b/i,
    title: "Custom portal & external system integrations",
    description: "Gated portal workflows and third-party enterprise integrations are deferred to a separate phase.",
  },
  {
    id: "mobile_app",
    pattern: /\b(native\s+app|ios\s+app|android\s+app|mobile\s+app)\b/i,
    title: "Native mobile application builds",
    description: "App Store and Google Play builds are outside this phase and quoted separately.",
  },
  {
    id: "website",
    pattern: /\b(website\s+design|website\s+build|web\s+development)\b/i,
    title: "Website design & frontend development",
    description: "Web implementation is quoted separately after this engagement concludes.",
  },
];

/**
 * Extracts exclusion themes ONLY when the brief explicitly defers/excludes them,
 * and maps them to clean professional templates — never pasting raw sentences.
 */
function detectExclusionThemes(brief: string): ExclusionTemplate[] {
  const sentences = brief.split(/[.!?\n;]+/).map((s) => s.trim()).filter(Boolean);
  const found: ExclusionTemplate[] = [];
  const seen = new Set<string>();

  for (const sentence of sentences) {
    if (
      !/\b(phase\s*2|later|exclude|excluded|out\s+of\s+scope|not\s+included|don't\s+need|do\s+not\s+need|no\s+need\s+for|skip|without|excluding)\b/i.test(
        sentence,
      )
    ) {
      continue;
    }

    for (const tpl of MAPPED_EXCLUSION_TEMPLATES) {
      if (!seen.has(tpl.id) && tpl.pattern.test(sentence)) {
        seen.add(tpl.id);
        found.push(tpl);
      }
    }
  }

  return found;
}

/**
 * Splits `total` into an exact 40/30/30 schedule so sum(milestones) === total.
 */
export function build403030Milestones(
  total: number,
  deadline: ExtractedDeadline | null,
  nowMs = Date.now(),
) {
  const normalizedTotal = roundCurrency(total);
  const first = roundCurrency(normalizedTotal * 0.4);
  const second = roundCurrency(normalizedTotal * 0.3);
  const third = roundCurrency(Math.max(0, normalizedTotal - first - second));

  const totalDays = deadline?.totalDays ?? 42;
  const depositDay = Math.min(5, Math.max(2, Math.round(totalDays * 0.12)));
  const midDay = Math.max(depositDay + 3, Math.round(totalDays * 0.55));
  const finalDue = deadline?.finalDueDate ?? datePlusDays(nowMs, totalDays);

  return [
    {
      title: "Kickoff deposit (40%)",
      amount: first,
      dueDate: datePlusDays(nowMs, depositDay),
    },
    {
      title: "Mid-project milestone sign-off (30%)",
      amount: second,
      dueDate: datePlusDays(nowMs, midDay),
    },
    {
      title: "Final delivery & hand-off (30%)",
      amount: third,
      dueDate: finalDue,
    },
  ];
}

export function parseBriefSignals(brief: string, nowMs = Date.now()): ParsedBriefSignals {
  const intent = classifyProjectIntent(brief);
  const clientName = extractClientName(brief);
  const budget = extractBudget(brief);
  const counts = extractCounts(brief);
  const deadline = extractDeadline(brief, nowMs);
  const mentionsBackendTech =
    /\b(auth|authentication|login|sign[\s-]?in|oauth|database|postgres|supabase|sql|mongodb|backend|rest\s*api|graphql|api\s+integration|webhook)\b/i.test(
      brief,
    );
  const exclusionThemes = detectExclusionThemes(brief).map((t) => t.id);

  return {
    intent,
    clientName,
    budget,
    counts,
    deadline,
    mentionsBackendTech,
    exclusionThemes,
  };
}

function mergeExclusions(
  mappedFromBrief: ExclusionTemplate[],
  defaults: Array<{ title: string; description: string }>,
): Array<{ title: string; description: string }> {
  const result: Array<{ title: string; description: string }> = [];
  const seenTitles = new Set<string>();

  const pushUnique = (item: { title: string; description: string }) => {
    const key = item.title.toLowerCase().split(/\s+/).slice(0, 2).join(" ");
    if (seenTitles.has(key)) return;
    seenTitles.add(key);
    result.push(item);
  };

  for (const item of mappedFromBrief) {
    pushUnique({ title: item.title, description: item.description });
  }
  for (const item of defaults) {
    pushUnique(item);
  }

  return result.slice(0, 5);
}

/**
 * Deterministic keyword/intent scope drafter used when no external LLM key is
 * configured. Extracts project type, budget, page/screen counts, deadlines, and
 * client names, and builds clean type-specific templates without echoing raw
 * brief sentences or inventing unrelated backend/auth deliverables.
 */
export function draftScopeFallback(brief: string, nowMs = Date.now()): DraftedScope {
  const signals = parseBriefSignals(brief, nowMs);
  const mappedExclusions = detectExclusionThemes(brief);
  const timelinePhrase = signals.deadline ? ` targeting completion in ${signals.deadline.label}` : "";

  switch (signals.intent) {
    case "website": {
      const pages = signals.counts.pages;
      const pageLabel = pages ? `${pages} ${pages === 1 ? "page" : "pages"}` : "core marketing pages";
      const budget = signals.budget ?? (pages ? Math.max(4500, pages * 1800) : 12000);
      const isRedesign = /\bredesign|refresh|rebuild\b/i.test(brief);
      const baseTitle = isRedesign ? "Website Redesign" : "Marketing Website Design & Build";
      const title = pages ? `${baseTitle} (${pages} ${pages === 1 ? "Page" : "Pages"})` : baseTitle;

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
          description: "Page metadata, social sharing tags, clean URL redirects, and launch verification.",
        },
        ...(signals.mentionsBackendTech
          ? [
              {
                title: "Backend & integration wiring",
                description: "Configured endpoints, persistence, and account flows explicitly requested in the brief.",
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
          title: pages ? `Additional pages beyond ${pages} pages` : "Additional pages beyond agreed sitemap",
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

    case "branding": {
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
          description: "Primary wordmark, secondary lockup, and icon mark delivered in SVG, PNG, and vector formats.",
        },
        {
          title: "Color palette & typography system",
          description: "Accessible brand color pairings, font hierarchy, and digital/print specifications.",
        },
        {
          title: "Brand guidelines book",
          description: "Clear usage standards, spacing rules, and visual do/don't examples in PDF and editable format.",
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

    case "mobile_app": {
      const screens = signals.counts.screens;
      const screenLabel = screens ? `${screens} ${screens === 1 ? "screen" : "screens"}` : "core mobile screens";
      const budget = signals.budget ?? (screens ? Math.max(12000, screens * 1400) : 18000);
      const title = screens
        ? `Mobile App Design & Build (${screens} ${screens === 1 ? "Screen" : "Screens"})`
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
                description: "User sign-in, persistent data storage, and connected backend endpoints specified in the brief.",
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

    case "ecommerce": {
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
          description: "Desktop and mobile templates for home, collections, product pages, cart drawer, and checkout styling.",
        },
        {
          title: "Catalog, shipping & checkout setup",
          description: catalogNote,
        },
        ...(signals.mentionsBackendTech
          ? [
              {
                title: "Custom backend & integration setup",
                description: "Requested API/data sync and customer account workflows outlined in the brief.",
              },
            ]
          : []),
        {
          title: "Pre-launch QA, order test & team hand-off",
          description: "End-to-end test orders, mobile verification, and training walkthrough for store staff.",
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

    case "marketing_seo": {
      const budget = signals.budget ?? 6500;
      const title = /\bads|ppc|campaign\b/i.test(brief)
        ? "SEO & Performance Marketing Campaign"
        : "Technical SEO & Organic Growth Sprint";

      const deliverables = [
        {
          title: "Technical SEO & analytics audit",
          description: "Crawl health review, Core Web Vitals findings, and prioritized technical fix checklist.",
        },
        {
          title: "Keyword research & search intent map",
          description: "Competitor gap analysis and target keyword clusters mapped to commercial pages.",
        },
        {
          title: "On-page optimization & conversion tracking",
          description: "Optimized metadata, heading hierarchy, internal links, and verified goal tracking.",
        },
        {
          title: "Campaign setup & performance reporting dashboard",
          description: "Structured reporting summary with KPI benchmarks and 90-day prioritized growth roadmap.",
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
          description: "Search engine algorithms are external; work covers best-practice execution and reporting.",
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

    case "video": {
      const videos = signals.counts.videos;
      const videoLabel = videos ? `${videos} ${videos === 1 ? "video" : "videos"}` : "flagship video package";
      const budget = signals.budget ?? (videos ? Math.max(4000, videos * 2500) : 7500);
      const title = videos
        ? `Video Production & Editing (${videos} ${videos === 1 ? "Video" : "Videos"})`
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
          description: "Pacing cut, color polish, licensed background music, and balanced voiceover/sound mix.",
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

    case "copywriting": {
      const pages = signals.counts.pages;
      const pieces = signals.counts.pieces;
      const countText = pages
        ? `${pages} ${pages === 1 ? "page" : "pages"}`
        : pieces
          ? `${pieces} content pieces`
          : "core conversion assets";
      const budget = signals.budget ?? 4500;
      const title = pages
        ? `Conversion Copywriting (${pages} ${pages === 1 ? "Page" : "Pages"})`
        : pieces
          ? `Copywriting & Content Package (${pieces} Pieces)`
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

    case "generic":
    default: {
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
                description: "Requested system, data, and endpoint work explicitly described in the brief.",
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
  }
}
