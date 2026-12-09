"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Sparkles } from "lucide-react";

import {
  demoSignInAction,
  forgotPasswordAction,
  resetPasswordAction,
  signInAction,
  signUpAction,
  type AuthFormState,
} from "@/app/(auth)/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const INITIAL_STATE: AuthFormState = {};

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages || messages.length === 0) return null;
  return (
    <p className="text-xs font-medium text-destructive" role="alert">
      {messages[0]}
    </p>
  );
}

function ErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
      <span>{message}</span>
    </div>
  );
}

export function DemoSignInButton({
  highlight = false,
  disabled = false,
}: {
  highlight?: boolean;
  disabled?: boolean;
}) {
  const [state, action, isPending] = useActionState(demoSignInAction, INITIAL_STATE);

  return (
    <form action={action} className="space-y-2.5">
      <div
        className={cn(
          "rounded-xl border p-3.5 transition-colors",
          highlight
            ? "border-primary/40 bg-accent/60 ring-2 ring-primary/15"
            : "border-zinc-200 bg-zinc-50/70",
        )}
      >
        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-zinc-900">One-Click Demo Sandbox</p>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
              Starts your own private <span className="font-medium text-zinc-800">Northstar Studio</span>{" "}
              sandbox with 3 seeded projects, scope shields, and 1 pending change order.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
            <Sparkles className="size-3" />
            Instant
          </span>
        </div>

        <Button
          type="submit"
          variant={highlight ? "default" : "outline"}
          className="h-9 w-full font-medium"
          disabled={disabled || isPending}
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Opening demo workspace...
            </>
          ) : (
            "Enter Demo Workspace"
          )}
        </Button>
      </div>

      <ErrorBanner message={state.error} />
    </form>
  );
}

export function LoginForm({
  nextPath = "/dashboard",
  initialError,
  highlightDemo = false,
  demoEnabled = true,
  supabaseReady = true,
}: {
  nextPath?: string;
  initialError?: string;
  highlightDemo?: boolean;
  demoEnabled?: boolean;
  supabaseReady?: boolean;
}) {
  const [state, action, isPending] = useActionState(signInAction, INITIAL_STATE);
  const errorText = state.error ?? initialError;

  return (
    <div className="space-y-5">
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={nextPath} />

        <ErrorBanner message={errorText} />

        <div className="space-y-1.5">
          <Label htmlFor="login-email">Work email</Label>
          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.values?.email ?? ""}
            placeholder="you@agency.com"
            aria-invalid={Boolean(state.fieldErrors?.email)}
            className="h-9"
          />
          <FieldError messages={state.fieldErrors?.email} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="login-password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="••••••••"
            aria-invalid={Boolean(state.fieldErrors?.password)}
            className="h-9"
          />
          <FieldError messages={state.fieldErrors?.password} />
        </div>

        <Button
          type="submit"
          className="h-9 w-full font-medium"
          disabled={!supabaseReady || isPending}
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Signing in...
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </form>

      {demoEnabled && (
        <>
          <div className="relative flex items-center py-0.5">
            <div className="grow border-t border-zinc-200" />
            <span className="mx-3 shrink text-xs font-medium text-zinc-500">
              or explore instantly
            </span>
            <div className="grow border-t border-zinc-200" />
          </div>

          <DemoSignInButton highlight={highlightDemo} disabled={!supabaseReady} />
        </>
      )}
    </div>
  );
}

export function SignupForm({
  demoEnabled = true,
  supabaseReady = true,
  selectedPlan,
  selectedCycle,
}: {
  demoEnabled?: boolean;
  supabaseReady?: boolean;
  selectedPlan?: "pro";
  selectedCycle?: "monthly" | "annual";
}) {
  const [state, action, isPending] = useActionState(signUpAction, INITIAL_STATE);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  if (state.message) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          <div className="space-y-1">
            <p className="font-medium">Check your inbox</p>
            <p className="text-xs leading-relaxed text-emerald-800">{state.message}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {selectedPlan === "pro" && (
        <div className="flex items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-xs text-indigo-950">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            <strong>ScopeDesk Pro selected</strong> — after creating your account, we&apos;ll take
            you directly to Billing to activate Pro.
          </span>
        </div>
      )}

      <form action={action} className="space-y-4">
        {selectedPlan && <input type="hidden" name="plan" value={selectedPlan} />}
        {selectedCycle && <input type="hidden" name="cycle" value={selectedCycle} />}
        <input type="hidden" name="acceptTerms" value={acceptedTerms ? "true" : "false"} />

        <ErrorBanner message={state.error} />

        <div className="space-y-1.5">
          <Label htmlFor="signup-name">Full name</Label>
          <Input
            id="signup-name"
            name="fullName"
            type="text"
            autoComplete="name"
            required
            defaultValue={state.values?.fullName ?? ""}
            placeholder="Alex Rivera"
            aria-invalid={Boolean(state.fieldErrors?.fullName)}
            className="h-9"
          />
          <FieldError messages={state.fieldErrors?.fullName} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="signup-agency">
            Agency or studio name{" "}
            <span className="font-normal text-zinc-400">(optional)</span>
          </Label>
          <Input
            id="signup-agency"
            name="agencyName"
            type="text"
            autoComplete="organization"
            defaultValue={state.values?.agencyName ?? ""}
            placeholder="Northstar Studio"
            aria-invalid={Boolean(state.fieldErrors?.agencyName)}
            className="h-9"
          />
          <FieldError messages={state.fieldErrors?.agencyName} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="signup-email">Work email</Label>
          <Input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.values?.email ?? ""}
            placeholder="alex@northstar.studio"
            aria-invalid={Boolean(state.fieldErrors?.email)}
            className="h-9"
          />
          <FieldError messages={state.fieldErrors?.email} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="signup-password">Password</Label>
          <Input
            id="signup-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            placeholder="At least 8 characters"
            aria-invalid={Boolean(state.fieldErrors?.password)}
            className="h-9"
          />
          <p className="text-[11px] text-zinc-500">
            Use at least 8 characters with at least one letter and one number.
          </p>
          <FieldError messages={state.fieldErrors?.password} />
        </div>

        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-zinc-600">
            <Checkbox
              id="signup-accept-terms"
              checked={acceptedTerms}
              onCheckedChange={(checked) => setAcceptedTerms(Boolean(checked))}
              className="mt-0.5"
              aria-invalid={Boolean(state.fieldErrors?.acceptTerms)}
            />
            <span>
              I agree to the{" "}
              <Link
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-2"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-2"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          <FieldError messages={state.fieldErrors?.acceptTerms} />
        </div>

        <span
          title={
            !supabaseReady
              ? "Authentication is not configured on this deployment"
              : !acceptedTerms
                ? "Agree to the Terms of Service and Privacy Policy to continue"
                : undefined
          }
          className="block"
        >
          <Button
            type="submit"
            className="h-9 w-full font-medium"
            disabled={!supabaseReady || isPending || !acceptedTerms}
          >
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Creating workspace...
              </>
            ) : selectedPlan === "pro" ? (
              "Create account & continue to Pro"
            ) : (
              "Create free account"
            )}
          </Button>
        </span>
      </form>

      {demoEnabled && (
        <>
          <div className="relative flex items-center py-0.5">
            <div className="grow border-t border-zinc-200" />
            <span className="mx-3 shrink text-xs font-medium text-zinc-500">
              want to preview first?
            </span>
            <div className="grow border-t border-zinc-200" />
          </div>

          <DemoSignInButton disabled={!supabaseReady} />
        </>
      )}
    </div>
  );
}

export function ForgotPasswordForm({
  initialError,
  supabaseReady = true,
}: {
  initialError?: string;
  supabaseReady?: boolean;
}) {
  const [state, action, isPending] = useActionState(forgotPasswordAction, INITIAL_STATE);
  const errorText = state.error ?? initialError;

  if (state.message) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <div className="space-y-1">
              <p className="font-medium">Reset instructions sent</p>
              <p className="text-xs leading-relaxed text-emerald-800">{state.message}</p>
            </div>
          </div>
        </div>
        <Link
          href="/login"
          className={cn(buttonVariants({ variant: "outline" }), "h-9 w-full font-medium")}
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <ErrorBanner message={errorText} />

      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">Work email</Label>
        <Input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email ?? ""}
          placeholder="you@agency.com"
          aria-invalid={Boolean(state.fieldErrors?.email)}
          className="h-9"
        />
        <FieldError messages={state.fieldErrors?.email} />
      </div>

      <Button
        type="submit"
        className="h-9 w-full font-medium"
        disabled={!supabaseReady || isPending}
      >
        {isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Sending reset link…
          </>
        ) : (
          "Send password reset link"
        )}
      </Button>
    </form>
  );
}

export function ResetPasswordForm({
  supabaseReady = true,
}: {
  supabaseReady?: boolean;
}) {
  const [state, action, isPending] = useActionState(resetPasswordAction, INITIAL_STATE);

  if (state.message) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <div className="space-y-1">
              <p className="font-medium">Password updated</p>
              <p className="text-xs leading-relaxed text-emerald-800">{state.message}</p>
            </div>
          </div>
        </div>
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ variant: "default" }), "h-9 w-full font-medium")}
        >
          Go to Dashboard
          <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <ErrorBanner message={state.error} />

      <div className="space-y-1.5">
        <Label htmlFor="reset-password">New password</Label>
        <Input
          id="reset-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          placeholder="At least 8 characters"
          aria-invalid={Boolean(state.fieldErrors?.password)}
          className="h-9"
        />
        <p className="text-[11px] text-zinc-500">
          Use at least 8 characters with at least one letter and one number.
        </p>
        <FieldError messages={state.fieldErrors?.password} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reset-confirm-password">Confirm new password</Label>
        <Input
          id="reset-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          placeholder="Re-enter your new password"
          aria-invalid={Boolean(state.fieldErrors?.confirmPassword)}
          className="h-9"
        />
        <FieldError messages={state.fieldErrors?.confirmPassword} />
      </div>

      <Button
        type="submit"
        className="h-9 w-full font-medium"
        disabled={!supabaseReady || isPending}
      >
        {isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Updating password…
          </>
        ) : (
          "Update password"
        )}
      </Button>
    </form>
  );
}
