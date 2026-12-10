"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  countLiveDemoUsers,
  DEMO_CREATE_RATE_LIMIT,
  DEMO_CREATE_WINDOW_MS,
  DEMO_MAX_LIVE_USERS,
  provisionDemoLogin,
} from "@/lib/demo/session";
import { getAppUrl, isDemoEnabled, isSupabaseConfigured } from "@/lib/env";
import { readFormString } from "@/lib/form-data";
import { pluralize } from "@/lib/format";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  fieldErrorsFrom,
  forgotPasswordSchema,
  resetPasswordSchema,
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
  "Authentication is not configured on this deployment yet. Please contact the workspace administrator.";

// AUTH: public by design (credential sign-in); Zod-validated email/password verified by Supabase Auth
export async function signInAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const values = { email: readFormString(formData, "email") };
  const parsed = signInSchema.safeParse({
    email: readFormString(formData, "email"),
    password: readFormString(formData, "password"),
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

  redirect(safeRedirectPath(readFormString(formData, "next")));
}

// AUTH: public by design (account registration); Zod + Terms consent + Supabase Auth email confirmation
export async function signUpAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const acceptTermsRaw = readFormString(formData, "acceptTerms");
  const acceptTerms = acceptTermsRaw === "true" || acceptTermsRaw === "on";
  const selectedPlan = readFormString(formData, "plan") === "pro" ? "pro" : undefined;
  const selectedCycle = readFormString(formData, "cycle") === "annual" ? "annual" : undefined;

  const values = {
    fullName: readFormString(formData, "fullName"),
    agencyName: readFormString(formData, "agencyName"),
    email: readFormString(formData, "email"),
    acceptTerms: acceptTerms ? "true" : "false",
  };
  const parsed = signUpSchema.safeParse({
    fullName: values.fullName,
    agencyName: values.agencyName,
    email: values.email,
    password: readFormString(formData, "password"),
    acceptTerms,
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error), values };

  const { email, password, fullName, agencyName } = parsed.data;
  const postSignupPath =
    selectedPlan === "pro"
      ? `/dashboard/billing?plan=pro${selectedCycle === "annual" ? "&cycle=annual" : ""}`
      : "/dashboard";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getAppUrl()}/auth/callback?next=${encodeURIComponent(postSignupPath)}`,
      data: {
        full_name: fullName,
        agency_name: agencyName || null,
        terms_accepted_at: new Date().toISOString(),
      },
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
  if (data.session) redirect(postSignupPath);

  // Same response whether or not the address already exists (no enumeration).
  return {
    message: `Almost there! We sent a confirmation link to ${email}. Open it to activate your workspace.`,
  };
}

// AUTH: public by design (password recovery request); per-IP rate limit (5/15m) + non-enumerating response
export async function forgotPasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const rawEmail = readFormString(formData, "email");
  const parsed = forgotPasswordSchema.safeParse({ email: rawEmail });
  if (!parsed.success) {
    return {
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: { email: rawEmail },
    };
  }

  const reqHeaders = await headers();
  const ip = clientIp(reqHeaders);
  const limit = await rateLimit(`forgot-password:${ip}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return {
      error: `Too many password reset requests. Please wait about ${pluralize(minutes, "minute")} and try again.`,
      values: { email: rawEmail },
    };
  }

  const { email } = parsed.data;
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getAppUrl()}/auth/callback?next=/reset-password`,
    });
    if (error) {
      // Never disclose whether the email exists; log server-side only.
      console.error("[auth:forgot-password]", error.code ?? error.message);
    }
  } catch (err) {
    console.error("[auth:forgot-password]", err);
  }

  // Identical response whether or not an account exists for this email.
  return {
    message: `If an account exists for ${email}, we sent a password reset link. Check your inbox and spam folder.`,
  };
}

// AUTH: signed-in recovery session via supabase.auth.getUser() (established by /auth/callback)
export async function resetPasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const parsed = resetPasswordSchema.safeParse({
    password: readFormString(formData, "password"),
    confirmPassword: readFormString(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error: "Your password reset session is missing or expired. Please request a new reset link.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "weak_password") {
      return { fieldErrors: { password: [error.message] } };
    }
    if (error.code === "same_password") {
      return {
        fieldErrors: { password: ["Choose a password different from your current password."] },
      };
    }
    console.error("[auth:reset-password]", error);
    return { error: "Could not update your password. Request a new reset link and try again." };
  }

  return {
    message: "Your password has been updated. You can now continue to your workspace.",
  };
}

// AUTH: public by design when ENABLE_DEMO_LOGIN=true; per-IP rate limit (5/hr) + 200 live demo sandbox cap
export async function demoSignInAction(): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };
  if (!isDemoEnabled()) return { error: "The demo account is disabled on this deployment." };

  // Service role needed: provisions a fresh passwordless temporary demo user (is_demo = true)
  // and seeds its isolated workspace before any end-user session exists.
  const admin = createAdminClient();
  if (!admin) {
    return {
      error: "The demo workspace is unavailable on this deployment right now.",
    };
  }

  const reqHeaders = await headers();
  const ip = clientIp(reqHeaders);

  let limit: Awaited<ReturnType<typeof rateLimit>>;
  let liveDemoCount: number;
  try {
    [limit, liveDemoCount] = await Promise.all([
      rateLimit(`demo-create:${ip}`, DEMO_CREATE_RATE_LIMIT, DEMO_CREATE_WINDOW_MS),
      countLiveDemoUsers(admin),
    ]);
  } catch (err) {
    console.error("[demo-login:preflight]", err);
    return {
      error:
        "We couldn't open the demo workspace right now. Please try again shortly or create a free account.",
    };
  }

  if (!limit.allowed) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return {
      error: `Too many demo workspaces started from this network. Please try again in about ${pluralize(minutes, "minute")}, or create a free account.`,
    };
  }

  if (liveDemoCount >= DEMO_MAX_LIVE_USERS) {
    return {
      error:
        "The live demo sandbox is temporarily at capacity. Please try again shortly, or create a free account to get started right away.",
    };
  }

  try {
    const supabase = await createClient();
    await provisionDemoLogin(admin, {
      onTokenReady: async (tokenHash) => {
        const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
        if (error) throw new Error(error.message);
      },
    });
  } catch (err) {
    console.error("[demo-login]", err);
    return {
      error:
        "We couldn't open the demo workspace right now. Please try again shortly or create a free account.",
    };
  }

  redirect("/dashboard");
}
