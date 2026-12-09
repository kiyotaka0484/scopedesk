import type { DraftedScope } from "@/lib/validations";

import {
  build403030Milestones,
  classifyProjectIntent,
  detectExclusionThemes,
  extractBudget,
  extractClientName,
  extractCounts,
  extractDeadline,
  mergeExclusions,
  parseBriefSignals,
  type DraftTemplateBuilder,
  type ExtractedCounts,
  type ExtractedDeadline,
  type ParsedBriefSignals,
  type ProjectIntent,
} from "@/lib/ai/brief-parser";
import {
  buildBrandingDraft,
  buildCopywritingDraft,
  buildGenericDraft,
  buildMarketingSeoDraft,
  buildVideoDraft,
} from "@/lib/ai/templates/creative-templates";
import {
  buildEcommerceDraft,
  buildMobileAppDraft,
  buildWebsiteDraft,
} from "@/lib/ai/templates/digital-templates";

export {
  build403030Milestones,
  classifyProjectIntent,
  extractBudget,
  extractClientName,
  extractCounts,
  extractDeadline,
  mergeExclusions,
  parseBriefSignals,
  type ExtractedCounts,
  type ExtractedDeadline,
  type ParsedBriefSignals,
  type ProjectIntent,
};

const INTENT_BUILDERS: Record<ProjectIntent, DraftTemplateBuilder> = {
  website: buildWebsiteDraft,
  branding: buildBrandingDraft,
  mobile_app: buildMobileAppDraft,
  ecommerce: buildEcommerceDraft,
  marketing_seo: buildMarketingSeoDraft,
  video: buildVideoDraft,
  copywriting: buildCopywritingDraft,
  generic: buildGenericDraft,
};

/**
 * Deterministic keyword/intent scope drafter used when no external LLM key is
 * configured. Extracts project type, budget, page/screen counts, deadlines, and
 * client names, and builds clean type-specific templates without echoing raw
 * brief sentences or inventing unrelated backend/auth deliverables.
 */
export function draftScopeFallback(brief: string, nowMs = Date.now()): DraftedScope {
  const signals = parseBriefSignals(brief, nowMs);
  const mappedExclusions = detectExclusionThemes(brief);
  const timelinePhrase = signals.deadline
    ? ` targeting completion in ${signals.deadline.label}`
    : "";

  return INTENT_BUILDERS[signals.intent]({
    brief,
    nowMs,
    signals,
    mappedExclusions,
    timelinePhrase,
  });
}
