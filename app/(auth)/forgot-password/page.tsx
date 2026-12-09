import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Forgot password",
};

type SearchParams = Promise<{
  error?: string | string[];
}>;

async function ForgotPasswordCard({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialError =
    rawError === "link_invalid"
      ? "That password reset link is invalid or expired. Request a new link below."
      : undefined;

  const supabaseReady = isSupabaseConfigured();

  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-xl font-semibold tracking-tight text-zinc-950">
          Reset your password
        </CardTitle>
        <CardDescription className="text-zinc-600">
          Enter the work email for your ScopeDesk account and we&apos;ll send a recovery link.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <ForgotPasswordForm initialError={initialError} supabaseReady={supabaseReady} />
      </CardContent>

      <CardFooter className="justify-center border-t border-zinc-100 bg-zinc-50/60 py-3.5 text-xs text-zinc-600">
        Remembered your password?{" "}
        <Link href="/login" className="ml-1 font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  );
}

export default function ForgotPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <ForgotPasswordCard searchParams={searchParams} />
    </Suspense>
  );
}
