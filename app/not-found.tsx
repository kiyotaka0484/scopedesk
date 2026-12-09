import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50/70">
      <header className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="max-w-md text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-zinc-200 bg-white">
            <ShieldAlert className="size-5 text-zinc-600" />
          </div>
          <p className="tabular mt-4 font-mono text-xs font-semibold text-primary">404</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">
            Page or proposal not found
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            The link may be incorrect, or this proposal is still in draft mode and has not been
            shared yet.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ArrowLeft className="size-3.5" />
              Back to home
            </Link>
            <Link href="/dashboard" className={buttonVariants({ variant: "default", size: "sm" })}>
              Go to dashboard
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
