// AUTH: signed-in user via supabase.auth.getUser(); per-user+IP rate limit (20/5m)
import { NextResponse, type NextRequest } from "next/server";

import { draftScopeFallback } from "@/lib/ai/fallback-drafter";
import { isSupabaseConfigured } from "@/lib/env";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  aiDraftOutputSchema,
  aiDraftRequestSchema,
  fieldErrorsFrom,
  type DraftedScope,
} from "@/lib/validations";

const PLACEHOLDER_KEYS = new Set(["", "your-ai-provider-api-key"]);

function buildPrompt(brief: string, currency: string) {
  const today = new Date().toISOString().slice(0, 10);
  return `You are a senior agency producer converting a messy client email/message into a clear, scope-protected proposal.
Today's date is ${today}. Preferred currency: ${currency}.

Return ONLY valid JSON matching this exact shape (no markdown, no code fences):
{
  "title": "Concise project title (max 80 chars)",
  "clientName": "Client or company name inferred from brief (or 'Prospective Client')",
  "summary": "2-3 sentence executive summary",
  "deliverables": [
    { "title": "Specific deliverable", "description": "Short 1-sentence boundary/detail" }
  ],
  "outOfScope": [
    { "title": "Explicit exclusion", "description": "Why/what requires a paid change order" }
  ],
  "milestones": [
    { "title": "Milestone label (e.g. Kickoff deposit 40%)", "amount": 4000, "dueDate": "YYYY-MM-DD" }
  ]
}

Rules:
- Include 4 to 6 concrete deliverables.
- Include 3 to 5 explicit out-of-scope items that protect against common scope creep for this type of project (plus anything the client deferred).
- Include 2 to 4 realistic milestones with numeric amounts (if the brief mentions a budget, match it; otherwise estimate fairly) and future dueDate strings in YYYY-MM-DD format.

Client brief:
"""
${brief}
"""`;
}

async function generateWithGemini(apiKey: string, brief: string, currency: string) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: buildPrompt(brief, currency) }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.3,
        },
      }),
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (!res.ok) {
    throw new Error(`Gemini API responded with ${res.status}`);
  }

  const payload = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error("Gemini returned an empty response");
  return JSON.parse(rawText) as unknown;
}

async function generateWithOpenAI(apiKey: string, brief: string, currency: string) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "You extract structured, scope-protected agency proposals and output strict JSON.",
        },
        { role: "user", content: buildPrompt(brief, currency) },
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API responded with ${res.status}`);
  }

  const payload = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const rawText = payload.choices?.[0]?.message?.content;
  if (!rawText) throw new Error("OpenAI returned an empty response");
  return JSON.parse(rawText) as unknown;
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured on this server." },
      { status: 503 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  const limit = await rateLimit(`ai-draft:${user.id}:${clientIp(request.headers)}`, 20, 300_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many AI draft requests. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = aiDraftRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please paste a longer client brief.",
        fieldErrors: fieldErrorsFrom(parsed.error),
      },
      { status: 400 },
    );
  }

  const { brief, currency = "USD" } = parsed.data;
  const apiKey = process.env.AI_API_KEY?.trim() ?? "";
  const providerRaw = (process.env.AI_PROVIDER ?? "OPENAI").trim().toUpperCase();
  const hasLiveKey = !PLACEHOLDER_KEYS.has(apiKey);

  if (!hasLiveKey) {
    const data: DraftedScope = draftScopeFallback(brief);
    return NextResponse.json({
      ok: true,
      mode: "demo_template",
      provider: "fallback",
      data,
    });
  }

  try {
    const rawJson =
      providerRaw === "GEMINI"
        ? await generateWithGemini(apiKey, brief, currency)
        : await generateWithOpenAI(apiKey, brief, currency);

    const validated = aiDraftOutputSchema.safeParse(rawJson);
    if (!validated.success) {
      throw new Error("LLM output failed schema validation");
    }

    return NextResponse.json({
      ok: true,
      mode: "live_llm",
      provider: providerRaw === "GEMINI" ? "GEMINI" : "OPENAI",
      data: validated.data,
    });
  } catch (err) {
    console.error("[ai:draft-scope] Falling back to template:", err);
    const data = draftScopeFallback(brief);
    return NextResponse.json({
      ok: true,
      mode: "demo_template",
      provider: "fallback",
      notice: "Live AI request was unavailable; generated a smart template draft instead.",
      data,
    });
  }
}
