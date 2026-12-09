import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Info } from "lucide-react";

import { SignupForm } from "@/components/auth/auth-forms";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isDemoEnabled, isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Create account",
};

type SearchParams = Promise<{
  plan?: string | string[];
  cycle?: string | string[];
}>;

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function SignupCard({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawPlan = firstParam(params.plan);
  const rawCycle = firstParam(params.cycle);
  const selectedPlan = rawPlan === "pro" ? "pro" : undefined;
  const selectedCycle =
    rawCycle === "annual" || rawCycle === "monthly" ? rawCycle : undefined;

  const supabaseReady = isSupabaseConfigured();
  const demoEnabled = isDemoEnabled();

  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-xl font-semibold tracking-tight text-zinc-950">
          Create your agency workspace
        </CardTitle>
        <CardDescription className="text-zinc-600">
          {selectedPlan === "pro"
            ? "Create your account to activate ScopeDesk Pro with unlimited projects and custom branding."
            : "Start free with up to 3 active proposals and scope-creep protection."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {!supabaseReady && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-medium">Workspace setup incomplete</p>
                <p className="mt-0.5 text-amber-800">
                  Authentication and database connections are not configured on this deployment yet.
                  Please contact the workspace administrator.
                </p>
              </div>
            </div>
          </div>
        )}
        <SignupForm
          demoEnabled={demoEnabled}
          supabaseReady={supabaseReady}
          selectedPlan={selectedPlan}
          selectedCycle={selectedCycle}
        />
      </CardContent>

      <CardFooter className="justify-center border-t border-zinc-100 bg-zinc-50/60 py-3.5 text-xs text-zinc-600">
        Already have an account?{" "}
        <Link href="/login" className="ml-1 font-medium text-primary hover:underline">
          Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}

function SignupSkeleton() {
  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader>
        <div className="h-6 w-52 animate-pulse rounded bg-zinc-100" />
        <div className="mt-1 h-4 w-72 animate-pulse rounded bg-zinc-100" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-100" />
      </CardContent>
    </Card>
  );
}

export default function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<SignupSkeleton />}>
      <SignupCard searchParams={searchParams} />
    </Suspense>
  );
}
