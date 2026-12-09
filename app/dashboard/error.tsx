"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard:error]", error);
  }, [error]);

  return (
    <div className="mx-auto my-12 max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-2xs">
      <div className="mx-auto flex size-11 items-center justify-center rounded-full border border-red-200 bg-red-50">
        <AlertTriangle className="size-5 text-red-600" />
      </div>
      <h2 className="mt-4 text-lg font-semibold tracking-tight text-zinc-950">
        Unable to load workspace view
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600">
        We couldn&apos;t complete this request. Try reloading, or return to your dashboard.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button type="button" size="sm" onClick={reset}>
          <RotateCcw className="size-3.5" />
          Try again
        </Button>
        <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
