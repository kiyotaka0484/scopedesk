"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { Button, buttonVariants } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app:error]", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50/70">
      <header className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-2xs">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full border border-red-200 bg-red-50">
            <AlertTriangle className="size-5 text-red-600" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-zinc-950">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            An unexpected error occurred while rendering this page. You can retry safely or return
            home.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button type="button" size="sm" onClick={reset}>
              <RotateCcw className="size-3.5" />
              Try again
            </Button>
            <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Back to home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
