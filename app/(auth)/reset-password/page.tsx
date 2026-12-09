import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";

import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Choose a new password",
};

async function ResetPasswordCard() {
  const supabaseReady = isSupabaseConfigured();
  let hasSession = false;

  if (supabaseReady) {
    try {
      const user = await getCurrentUser();
      hasSession = Boolean(user);
    } catch {
      hasSession = false;
    }
  }

  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-xl font-semibold tracking-tight text-zinc-950">
          Set a new password
        </CardTitle>
        <CardDescription className="text-zinc-600">
          Choose a strong new password for your ScopeDesk account.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {!hasSession ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-950"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Reset link expired or missing</p>
                <p className="mt-0.5 text-amber-900">
                  Open the password recovery link directly from your email inbox, or request a fresh
                  reset link.
                </p>
              </div>
            </div>
            <Link
              href="/forgot-password"
              className={cn(buttonVariants({ variant: "default" }), "h-9 w-full font-medium")}
            >
              Request a new reset link
            </Link>
          </div>
        ) : (
          <ResetPasswordForm supabaseReady={supabaseReady} />
        )}
      </CardContent>

      <CardFooter className="justify-center border-t border-zinc-100 bg-zinc-50/60 py-3.5 text-xs text-zinc-600">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  );
}

function ResetPasswordSkeleton() {
  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader>
        <div className="h-6 w-48 animate-pulse rounded bg-zinc-100" />
        <div className="mt-1 h-4 w-64 animate-pulse rounded bg-zinc-100" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetPasswordSkeleton />}>
      <ResetPasswordCard />
    </Suspense>
  );
}
