import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { InteractivePreview } from "@/components/landing/interactive-preview";
import { PricingSection } from "@/components/landing/pricing-section";
import { SiteFooter } from "@/components/layout/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

async function isSignedInRequest(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const user = await getCurrentUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

async function NavbarAuthActions() {
  if (await isSignedInRequest()) {
    return (
      <Link href="/dashboard" className={buttonVariants({ variant: "default", size: "sm" })}>
        Go to Dashboard
        <ArrowRight className="size-3.5" />
      </Link>
    );
  }

  return <NavbarAuthFallback />;
}

function NavbarAuthFallback() {
  return (
    <div className="flex items-center gap-2">
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        Sign in
      </Link>
      <Link href="/login?demo=1" className={buttonVariants({ variant: "default", size: "sm" })}>
        Try Demo
      </Link>
    </div>
  );
}

function HeroGuestCtas() {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
      <Link
        href="/login?demo=1"
        className={cn(buttonVariants({ size: "lg" }), "h-10 px-5 font-medium")}
      >
        Try One-Click Demo
        <ArrowRight className="size-4" />
      </Link>
      <Link
        href="/signup"
        className={cn(
          buttonVariants({ variant: "outline", size: "lg" }),
          "h-10 px-5 font-medium",
        )}
      >
        Create free account
      </Link>
    </div>
  );
}

async function HeroAuthCtas() {
  if (await isSignedInRequest()) {
    return (
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ size: "lg" }), "h-10 px-5 font-medium")}
        >
          Go to Dashboard
          <ArrowRight className="size-4" />
        </Link>
        <Link
          href="/dashboard/projects/new"
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "h-10 px-5 font-medium",
          )}
        >
          Create new proposal
        </Link>
      </div>
    );
  }

  return <HeroGuestCtas />;
}

function BottomGuestCtas() {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3">
      <Link
        href="/login?demo=1"
        className={cn(buttonVariants({ size: "lg" }), "h-10 px-5 font-medium")}
      >
        Launch Demo
      </Link>
      <Link
        href="/signup"
        className={cn(
          buttonVariants({ variant: "outline", size: "lg" }),
          "h-10 px-5 font-medium",
        )}
      >
        Sign up free
      </Link>
    </div>
  );
}

async function BottomAuthCtas() {
  if (await isSignedInRequest()) {
    return (
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ size: "lg" }), "h-10 px-5 font-medium")}
        >
          Go to Dashboard
          <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  return <BottomGuestCtas />;
}

async function PricingSectionAuthSlot() {
  const signedIn = await isSignedInRequest();
  return <PricingSection signedIn={signedIn} />;
}

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Explicit Out-of-Scope Shield",
    description:
      "Put exclusions right beside deliverables so boundaries are crystal clear before kickoff—never buried in a 14-page PDF.",
  },
  {
    icon: Lock,
    title: "Timestamped Scope Lock",
    description:
      "Once your client signs via their shareable portal link, deliverables, base fees, and milestones are signed and locked with a timestamped audit trail.",
  },
  {
    icon: FileSpreadsheet,
    title: "Paid Change Orders",
    description:
      "Turn every \"quick favor\" or new request into a priced, timeline-adjusted change order your client approves in one click.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Define deliverables & boundaries",
    description:
      "List included deliverables, explicit out-of-scope items, and payment milestones in a clean client-ready layout—or start from a template or brief.",
  },
  {
    step: "02",
    title: "Share one portal link",
    description:
      "Your client reviews the scope without creating a password; once signed, the scope is locked with a timestamped SHA-256 audit trail.",
  },
  {
    step: "03",
    title: "Bill extras without awkwardness",
    description:
      "When new requests arrive mid-project, send a priced change order—or let clients submit a request for you to quote.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-950">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-zinc-600 md:flex"
          >
            <a href="#features" className="transition-colors hover:text-zinc-950">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-zinc-950">
              How it works
            </a>
            <a href="#pricing" className="transition-colors hover:text-zinc-950">
              Pricing
            </a>
          </nav>

          <Suspense fallback={<NavbarAuthFallback />}>
            <NavbarAuthActions />
          </Suspense>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-16">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700">
              <Sparkles className="size-3.5 text-primary" />
              Built for freelancers &amp; boutique agencies
            </div>

            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-zinc-950 sm:text-5xl sm:leading-[1.1]">
              Send proposals that lock scope and kill unpaid extras.
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg">
              ScopeDesk combines clean client proposals, an explicit out-of-scope shield, and a
              one-link approval portal—so every mid-project add-on becomes a paid change order.
            </p>

            <Suspense fallback={<HeroGuestCtas />}>
              <HeroAuthCtas />
            </Suspense>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-600" />
                No client login required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-600" />
                Signed and locked, with a timestamped audit trail
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-600" />
                Free for up to 3 active proposals
              </span>
            </div>
          </div>

          {/* Interactive Product Preview */}
          <div className="mt-14">
            <div className="mb-3 flex items-center justify-center gap-2 text-xs text-zinc-500">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Interactive preview — check deliverables, sign the scope, or approve the change order
              below
            </div>
            <InteractivePreview />
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="border-t border-zinc-200/80 bg-zinc-50/50 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                Scope-Creep Shield
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
                Clarity before kickoff. Leverage after.
              </h2>
              <p className="mt-3 text-base text-zinc-600">
                Most scope creep happens because exclusions were buried and approvals lived in
                scattered email threads. ScopeDesk keeps every proposal signed and locked, with a
                timestamped audit trail in one portal.
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="rounded-xl border border-zinc-200 bg-white p-6 shadow-2xs"
                >
                  <div className="flex size-10 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-primary">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-zinc-950">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-zinc-200/80 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                How it works
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
                From proposal to signed lock in three steps.
              </h2>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-zinc-200/90 bg-zinc-50/40 p-6"
                >
                  <span className="tabular font-mono text-xs font-semibold text-primary">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-zinc-950">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <Suspense fallback={<PricingSection />}>
          <PricingSectionAuthSlot />
        </Suspense>

        {/* Bottom CTA */}
        <section className="border-t border-zinc-200/80 bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-8 sm:flex-row sm:items-center sm:p-10">
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">
                  Ready to protect your next project?
                </h2>
                <p className="max-w-lg text-sm text-zinc-600">
                  Open the pre-seeded demo workspace with one click, or create a free agency
                  account in under a minute.
                </p>
              </div>
              <Suspense fallback={<BottomGuestCtas />}>
                <BottomAuthCtas />
              </Suspense>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter showMarketingLinks />
    </div>
  );
}
