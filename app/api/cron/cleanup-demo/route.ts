// AUTH: CRON_SECRET bearer token verified with SHA-256 timingSafeEqual
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { cleanupExpiredDemoUsers } from "@/lib/demo/session";
import { getCronSecret } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

const bearerHeaderSchema = z
  .string()
  .trim()
  .regex(/^Bearer\s+(\S+)$/i, "Missing Bearer token")
  .transform((value) => value.replace(/^Bearer\s+/i, ""));

function sha256(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

function constantTimeSecretEqual(provided: string, expected: string) {
  return timingSafeEqual(sha256(provided), sha256(expected));
}

async function handleCleanup(request: NextRequest) {
  const expectedSecret = getCronSecret();
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured." },
      { status: 503 },
    );
  }

  const authHeader = request.headers.get("authorization");
  const parsedAuth = bearerHeaderSchema.safeParse(authHeader);
  if (!parsedAuth.success || !constantTimeSecretEqual(parsedAuth.data, expectedSecret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  // Service role needed: purges expired temporary sandboxes across users via auth.admin.deleteUser
  // (strictly restricted in cleanupExpiredDemoUsers to profiles.is_demo = true AND older than DEMO_TTL_MS).
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
      { status: 503 },
    );
  }

  try {
    const result = await cleanupExpiredDemoUsers(admin);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[cron:cleanup-demo]", err);
    return NextResponse.json(
      { ok: false, error: "Failed to clean up expired demo workspaces." },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  return handleCleanup(request);
}

export async function POST(request: NextRequest) {
  return handleCleanup(request);
}
