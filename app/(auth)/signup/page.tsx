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

async function SignupCard() {
  const supabaseReady = isSupabaseConfigured();
  const demoEnabled = isDemoEnabled();

  return (
    <Card className="border-zinc-200/90 bg-white shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-xl font-semibold tracking-tight text-zinc-950">
          Create your agency workspace
        </CardTitle>
        <CardDescription className="text-zinc-600">
          Start free with up to 3 active proposals and scope-creep protection.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {!supabaseReady && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-medium">Supabase environment variables required</p>
                <p className="mt-0.5 text-amber-800">
                  Copy <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.example</code>{" "}
                  to <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code>{" "}
                  and apply{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                    supabase/schema.sql
                  </code>
                  .
                </p>
              </div>
            </div>
          </div>
        )}
        <SignupForm demoEnabled={demoEnabled} supabaseReady={supabaseReady} />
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

export default function SignupPage() {
  return (
    <Suspense>
      <SignupCard />
    </Suspense>
  );
}
