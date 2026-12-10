import "server-only";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { resetDemoWorkspace } from "@/lib/demo/seed";
import { isStripeConfigured } from "@/lib/env";
import { canUseBrandColor } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  changePasswordSchema,
  fieldErrorsFrom,
  profileSettingsSchema,
  toggleDemoPlanSchema,
  type ChangePasswordInput,
  type ProfileSettingsInput,
} from "@/lib/validations";
import type { PlanTier } from "@/types/database";

import { invalidateWorkspace, requireAuthUser, type ActionResult } from "./shared";

export async function signOutImpl() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function leaveDemoToSignupImpl() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/signup");
}

export async function resetDemoWorkspaceImpl(): Promise<ActionResult> {
  const { supabase, user } = await requireAuthUser();
  if (!user) {
    return { ok: false, status: 401, error: "You must be signed in." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_demo")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile?.is_demo) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden: demo reset is only available inside a demo sandbox.",
    };
  }

  const limit = await rateLimit(`demo-reset:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) {
    return {
      ok: false,
      status: 429,
      error: "Too many demo resets in a short time. Please wait a minute and try again.",
    };
  }

  // Service role needed: resets locked demo projects (blocked for end-user JWTs by scope-lock triggers)
  // and re-seeds audit_events / signed_document_hash for this verified is_demo user only.
  const admin = createAdminClient();
  if (!admin) {
    return { ok: false, error: "Demo workspace reset is unavailable on this deployment." };
  }

  try {
    await resetDemoWorkspace(admin, user.id);
    invalidateWorkspace(user.id, { includeLayout: true });
    revalidatePath("/dashboard/billing");
    revalidatePath("/dashboard/settings");
    return { ok: true };
  } catch (err) {
    console.error("[demo-reset]", err);
    return { ok: false, error: "Could not reset the demo workspace." };
  }
}

export async function updateProfileSettingsImpl(
  input: ProfileSettingsInput,
): Promise<ActionResult> {
  const parsed = profileSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted settings.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { fullName, agencyName, currency, brandColor } = parsed.data;
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier, brand_color")
    .eq("id", user.id)
    .maybeSingle();

  if (!canUseBrandColor(profile?.plan_tier, profile?.brand_color, brandColor)) {
    return {
      ok: false,
      code: "PLAN_LIMIT_BRANDING",
      error:
        "Custom agency brand colors are a Pro feature. Upgrade to Pro to customize your portal accent color.",
    };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      agency_name: agencyName,
      currency,
      brand_color: brandColor,
    })
    .eq("id", user.id);

  if (error) {
    console.error("[update-profile-settings]", error);
    return { ok: false, error: "Could not save agency settings." };
  }

  invalidateWorkspace(user.id, { includeLayout: true });
  revalidatePath("/dashboard/settings");
  revalidatePath("/p", "layout");
  return { ok: true };
}

export async function toggleDemoPlanImpl(input: {
  targetTier: PlanTier;
}): Promise<ActionResult> {
  if (isStripeConfigured()) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden (403): demo plan simulation is disabled when Stripe is configured.",
    };
  }

  const parsed = toggleDemoPlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400, error: "Invalid plan selection." };

  const { supabase, user } = await requireAuthUser();
  if (!user) return { ok: false, status: 401, error: "You must be signed in." };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_demo")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile?.is_demo) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden (403): Demo plan simulation is only available in demo sandbox accounts.",
    };
  }

  // Service role needed: profiles.plan_tier is excluded from authenticated UPDATE grants;
  // strictly scoped to id = user.id AND is_demo = true.
  const admin = createAdminClient();
  if (!admin) {
    return {
      ok: false,
      error: "Simulated plan upgrades are unavailable on this deployment.",
    };
  }

  // Service role needed: updates simulated plan_tier only for this verified demo sandbox row.
  const { data: updated, error } = await admin
    .from("profiles")
    .update({ plan_tier: parsed.data.targetTier })
    .eq("id", user.id)
    .eq("is_demo", true)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[toggle-demo-plan]", error);
    return { ok: false, error: "Could not update simulated plan tier." };
  }

  if (!updated) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Forbidden (403): Demo plan simulation is only available in demo sandbox accounts.",
    };
  }

  invalidateWorkspace(user.id, { includeLayout: true });
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/projects/new");
  return { ok: true };
}

export async function changePasswordImpl(
  input: ChangePasswordInput,
): Promise<ActionResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted password fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { supabase, user } = await requireAuthUser();
  if (!user || !user.email) {
    return { ok: false, status: 401, error: "You must be signed in." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_demo")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.is_demo) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Temporary demo sandboxes do not have a password. Create your own account first.",
    };
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });
  if (verifyError) {
    return {
      ok: false,
      error: "Current password is incorrect.",
      fieldErrors: { currentPassword: ["Current password is incorrect."] },
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });
  if (updateError) {
    if (updateError.code === "weak_password") {
      return {
        ok: false,
        error: updateError.message,
        fieldErrors: { newPassword: [updateError.message] },
      };
    }
    console.error("[change-password]", updateError);
    return { ok: false, error: "Could not update your password right now." };
  }

  return { ok: true };
}
