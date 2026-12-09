import "server-only";

import { getDemoEmail } from "@/lib/env";
import type { AdminClient } from "@/lib/supabase/admin";

/**
 * Ensures the demo auth user exists and returns a single-use, server-side
 * login token for it. No password is stored anywhere: the token is minted
 * with the service role (admin.generateLink) and immediately exchanged for a
 * session cookie via verifyOtp — it never leaves the server.
 */
export async function provisionDemoLogin(admin: AdminClient) {
  const email = getDemoEmail();

  const { error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: "Alex Rivera", agency_name: "Northstar Studio", is_demo: true },
  });

  const alreadyExists =
    createError &&
    (createError.code === "email_exists" ||
      createError.status === 422 ||
      /already (been )?registered|already exists/i.test(createError.message));
  if (createError && !alreadyExists) {
    throw new Error(`Could not create the demo user: ${createError.message}`);
  }

  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.user || !data.properties?.hashed_token) {
    throw new Error(`Could not start a demo session: ${error?.message ?? "missing token"}`);
  }

  return { userId: data.user.id, tokenHash: data.properties.hashed_token };
}

export function isDemoUserEmail(email: string | null | undefined) {
  return !!email && email.toLowerCase() === getDemoEmail();
}
