// AUTH: public by design (no-login client read); capability = 128-bit unguessable slug via SECURITY DEFINER get_public_project (excludes drafts)
import { NextResponse, type NextRequest } from "next/server";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { publicSlugSchema } from "@/lib/validations";
import type { PublicProject } from "@/types/portal";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured on this server." },
      { status: 503 },
    );
  }

  const { slug } = await params;
  const parsed = publicSlugSchema.safeParse(slug);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid proposal link." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_project", {
    p_slug: parsed.data,
  });

  if (error) {
    console.error("[portal:get]", error);
    return NextResponse.json(
      { ok: false, error: "Could not load this proposal." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json({ ok: false, error: "Proposal not found." }, { status: 404 });
  }

  return NextResponse.json(
    { ok: true, data: data as unknown as PublicProject },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
