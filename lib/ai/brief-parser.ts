import { pluralize } from "@/lib/format";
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

export type ExclusionTemplate = {
  id: string;
  pattern: RegExp;
  title: string;
  description: string;
};

export type DraftTemplateContext = {
  brief: string;
  nowMs: number;
  signals: ParsedBriefSignals;
  mappedExclusions: ExclusionTemplate[];
  timelinePhrase: string;
};

export type DraftTemplateBuilder = (ctx: DraftTemplateContext) => DraftedScope;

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

  const kMatch = brief.match(
    /(?:[$€£৳₹]|USD|EUR|GBP|CAD|AUD|NZD|CHF|BDT)?\s*(\d+(?:\.\d+)?)\s*(?:k|thousand)\b/i,
  );
  if (kMatch) {
    const num = Number(kMatch[1]) * 1000;
    if (Number.isFinite(num) && num >= 100 && num <= 99_999_999) {
      return roundCurrency(num);
    }
  }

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
  const weekMatch = brief.match(/\b(\d{1,2})\s*[- ]?weeks?\b/i);
  if (weekMatch) {
    const weeks = Number.parseInt(weekMatch[1], 10);
    if (weeks >= 1 && weeks <= 52) {
      const totalDays = weeks * 7;
      return {
        totalDays,
        label: pluralize(weeks, "week"),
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
        label: pluralize(months, "month"),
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
export function detectExclusionThemes(brief: string): ExclusionTemplate[] {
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

export function mergeExclusions(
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
