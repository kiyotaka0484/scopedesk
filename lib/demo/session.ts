import "server-only";

import { randomBytes } from "node:crypto";

import { seedDemoWorkspace } from "@/lib/demo/seed";
import type { AdminClient } from "@/lib/supabase/admin";

export const DEMO_EMAIL_DOMAIN = "demo.scopedesk.invalid";
export const DEMO_CREATE_RATE_LIMIT = 5;
export const DEMO_CREATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
export const DEMO_MAX_LIVE_USERS = 200;
export const DEMO_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function generateDemoEmail() {
  const id = randomBytes(10).toString("hex");
  return `demo-${id}@${DEMO_EMAIL_DOMAIN}`;
}

export async function countLiveDemoUsers(admin: AdminClient): Promise<number> {
  const { count, error } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("is_demo", true);

  if (error) {
    throw new Error(`Could not count live demo workspaces: ${error.message}`);
  }

  return count ?? 0;
}

/**
 * Provisions a fresh, isolated demo sandbox user with 3 seeded projects and
 * returns a single-use, server-side OTP token hash. No password is stored
 * anywhere; the token is minted via admin.generateLink and immediately
 * exchanged for a session cookie via verifyOtp.
 *
 * When `onTokenReady` is supplied, the OTP exchange runs in parallel with the
 * workspace seed's bulk inserts so Auth and Postgres round-trips overlap.
 */
export async function provisionDemoLogin(
  admin: AdminClient,
  options?: { onTokenReady?: (tokenHash: string) => Promise<void> },
) {
  const email = generateDemoEmail();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      full_name: "Alex Rivera",
      agency_name: "Northstar Studio",
      is_demo: true,
    },
  });

  if (createError || !created.user) {
    throw new Error(`Could not create the demo user: ${createError?.message ?? "missing user"}`);
  }

  const userId = created.user.id;

  try {
    // Seed the workspace and mint+verify the one-time login token in parallel.
    const seedPromise = seedDemoWorkspace(admin, userId);
    const linkAndVerifyPromise = admin.auth.admin
      .generateLink({
        type: "magiclink",
        email,
      })
      .then(async ({ data, error }) => {
        if (error || !data.properties?.hashed_token) {
          throw new Error(`Could not start a demo session: ${error?.message ?? "missing token"}`);
        }
        const tokenHash = data.properties.hashed_token;
        if (options?.onTokenReady) {
          await options.onTokenReady(tokenHash);
        }
        return tokenHash;
      });

    const [, tokenHash] = await Promise.all([seedPromise, linkAndVerifyPromise]);
    return { userId, email, tokenHash };
  } catch (err) {
    await admin.auth.admin.deleteUser(userId).catch(() => {});
    throw err;
  }
}

export async function cleanupExpiredDemoUsers(
  admin: AdminClient,
  maxAgeMs = DEMO_TTL_MS,
) {
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString();

  const { data: expired, error } = await admin
    .from("profiles")
    .select("id")
    .eq("is_demo", true)
    .lt("created_at", cutoff)
    .order("created_at", { ascending: true })
    .limit(250);

  if (error) {
    throw new Error(`Could not query expired demo workspaces: ${error.message}`);
  }

  const targets = expired ?? [];
  let deleted = 0;
  let failed = 0;

  const CHUNK_SIZE = 10;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const chunk = targets.slice(i, i + CHUNK_SIZE);
    const results = await Promise.allSettled(
      chunk.map(async ({ id }) => {
        const { error: deleteError } = await admin.auth.admin.deleteUser(id);
        if (!deleteError) return;

        const notFound =
          deleteError.status === 404 || /not found/i.test(deleteError.message);
        if (notFound) {
          const { error: profileDeleteError } = await admin
            .from("profiles")
            .delete()
            .eq("id", id);
          if (!profileDeleteError) return;
          throw new Error(profileDeleteError.message);
        }

        throw new Error(deleteError.message);
      }),
    );

    for (const res of results) {
      if (res.status === "fulfilled") {
        deleted += 1;
      } else {
        failed += 1;
        console.error("[demo-cleanup:delete]", res.reason);
      }
    }
  }

  return {
    cutoff,
    scanned: targets.length,
    deleted,
    failed,
  };
}
