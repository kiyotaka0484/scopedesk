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
  // Service role needed: counts active temporary sandboxes across users to enforce DEMO_MAX_LIVE_USERS.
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

  // Service role needed: auth.admin.createUser creates a passwordless temporary demo user before any session exists.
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
    // Service role needed: auth.admin.generateLink mints a single-use server-side OTP for the freshly created demo user.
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
    // Service role needed: rolls back only the freshly provisioned demo userId if seeding or OTP verification fails.
    await admin.auth.admin.deleteUser(userId).catch(() => {});
    throw err;
  }
}

/**
 * Deletes expired temporary demo sandboxes.
 *
 * Strictly restricted to `profiles.is_demo = true` AND `created_at < cutoff`
 * (older than `DEMO_TTL_MS`, default 24 hours). Never queries or deletes real
 * non-demo user accounts.
 */
export async function cleanupExpiredDemoUsers(
  admin: AdminClient,
  maxAgeMs = DEMO_TTL_MS,
) {
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString();

  // Service role needed: scheduled cron queries across expired temporary sandboxes;
  // strictly filtered to is_demo = true AND created_at < cutoff (older than DEMO_TTL_MS).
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
        // Service role needed: auth.admin.deleteUser removes the expired demo user (cascading profile + projects).
        const { error: deleteError } = await admin.auth.admin.deleteUser(id);
        if (!deleteError) return;

        const notFound =
          deleteError.status === 404 || /not found/i.test(deleteError.message);
        if (notFound) {
          // Service role needed: removes orphaned demo profile row; strictly scoped to id AND is_demo = true.
          const { error: profileDeleteError } = await admin
            .from("profiles")
            .delete()
            .eq("id", id)
            .eq("is_demo", true);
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
