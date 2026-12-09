import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Info } from "lucide-react";

import { LoginForm } from "@/components/auth/auth-forms";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isDemoEnabled, isSupabaseConfigured } from "@/lib/env";
import { safeRedirectPath } from "@/lib/validations";

export const metadata: Metadata = {
  title: "Sign in",
};

type SearchParams = Promise<{
  next?: string | string[];
  error?: string | string[];
  demo?: string | string[];
}>;

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function SupabaseSetupNotice() {
  return (
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
      <div className="flex items-start gap-2">
        <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <div>
          <p className="font-medium">Supabase environment variables required</p>
          <p className="mt-0.5 text-amber-800">
            Copy <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.example</code> to{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code>, add your
            Supabase keys, and run{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">supabase/schema.sql</code>.
          </p>
        </div>
      </div>
    </div>
  );
}

async function LoginCard({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const nextPath = safeRedirectPath(firstParam(params.next));
  const errorParam = firstParam(params.error);
  const highlightDemo = firstParam(params.demo) === "1";

  const initialError =
    errorParam === "link_invalid"
      ? "That confirmation link is invalid or expired. Please sign in or request a new one."
      : undefined;

  const supabaseReady = isSupabaseConfigured();
  const demoEnabled = isDemoEnabled();

  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-xl font-semibold tracking-tight text-zinc-950">
          Sign in to ScopeDesk
        </CardTitle>
        <CardDescription className="text-zinc-600">
          Manage client proposals, scope locks, and paid change orders.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {!supabaseReady && <SupabaseSetupNotice />}
        <LoginForm
          nextPath={nextPath}
          initialError={initialError}
          highlightDemo={highlightDemo}
          demoEnabled={demoEnabled}
          supabaseReady={supabaseReady}
        />
      </CardContent>

      <CardFooter className="justify-center border-t border-zinc-100 bg-zinc-50/60 py-3.5 text-xs text-zinc-600">
        New to ScopeDesk?{" "}
        <Link href="/signup" className="ml-1 font-medium text-primary hover:underline">
          Create a free account
        </Link>
      </CardFooter>
    </Card>
  );
}

function LoginSkeleton() {
  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader>
        <div className="h-6 w-44 animate-pulse rounded bg-zinc-100" />
        <div className="mt-1 h-4 w-64 animate-pulse rounded bg-zinc-100" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
      </CardContent>
    </Card>
  );
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LoginSkeleton />}>
      <LoginCard searchParams={searchParams} />
    </Suspense>
  );
}
