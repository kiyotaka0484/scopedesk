"use server";

import { redirect } from "next/navigation";

import { ensureDemoWorkspace } from "@/lib/demo/seed";
import { provisionDemoLogin } from "@/lib/demo/session";
import { getAppUrl, isDemoEnabled, isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  fieldErrorsFrom,
  safeRedirectPath,
  signInSchema,
  signUpSchema,
  type FieldErrors,
} from "@/lib/validations";

export type AuthFormState = {
  error?: string;
  message?: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string>;
};

const NOT_CONFIGURED =
  "Supabase is not configured yet. Add your keys to .env.local (see .env.example) and restart the server.";

function str(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function signInAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const values = { email: str(formData, "email") };
  const parsed = signInSchema.safeParse({
    email: str(formData, "email"),
    password: str(formData, "password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const unconfirmed = error.code === "email_not_confirmed";
    return {
      error: unconfirmed
        ? "Please confirm your email address first — check your inbox for the link."
        : "Incorrect email or password.",
      values,
    };
  }

  redirect(safeRedirectPath(str(formData, "next")));
}

export async function signUpAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const values = {
    fullName: str(formData, "fullName"),
    agencyName: str(formData, "agencyName"),
    email: str(formData, "email"),
  };
  const parsed = signUpSchema.safeParse({ ...values, password: str(formData, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error), values };

  const { email, password, fullName, agencyName } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getAppUrl()}/auth/callback?next=/dashboard`,
      data: { full_name: fullName, agency_name: agencyName || null },
    },
  });

  if (error) {
    if (error.code === "weak_password") {
      return { fieldErrors: { password: [error.message] }, values };
    }
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { error: "Too many sign-up attempts. Please wait a minute and try again.", values };
    }
    return { error: "We couldn't create your account. Please try again.", values };
  }

  // Email confirmation disabled → we already have a session.
  if (data.session) redirect("/dashboard");

  // Same response whether or not the address already exists (no enumeration).
  return {
    message: `Almost there! We sent a confirmation link to ${email}. Open it to activate your workspace.`,
  };
}

export async function demoSignInAction(): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };
  if (!isDemoEnabled()) return { error: "The demo account is disabled on this deployment." };

  const admin = createAdminClient();
  if (!admin) {
    return {
      error: "Demo login needs SUPABASE_SERVICE_ROLE_KEY on the server (see .env.example).",
    };
  }

  try {
    const { userId, tokenHash } = await provisionDemoLogin(admin);
    await ensureDemoWorkspace(admin, userId);

    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error("[demo-login]", err);
    return {
      error:
        "We couldn't open the demo workspace. Make sure supabase/schema.sql has been applied, then try again.",
    };
  }

  redirect("/dashboard");
}
