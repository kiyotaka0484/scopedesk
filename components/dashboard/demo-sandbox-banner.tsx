"use client";

import { useTransition } from "react";
import { ArrowRight, FlaskConical, Loader2 } from "lucide-react";

import { leaveDemoToSignupAction } from "@/app/dashboard/actions";
import { ResetDemoButton } from "@/components/dashboard/reset-demo-button";
import { Button } from "@/components/ui/button";

export function DemoSandboxBanner() {
  const [isLeaving, startLeaveTransition] = useTransition();

  return (
    <div
      role="region"
      aria-label="Demo sandbox notice"
      className="border-b border-amber-200/80 bg-amber-50/90 text-amber-950"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2 sm:px-6">
        <div className="flex items-center gap-2 text-xs font-medium">
          <FlaskConical className="size-3.5 shrink-0 text-amber-700" />
          <span>Demo sandbox — data resets automatically</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ResetDemoButton />
          <Button
            type="button"
            size="sm"
            disabled={isLeaving}
            onClick={() => startLeaveTransition(() => leaveDemoToSignupAction())}
            className="h-8 text-xs"
          >
            {isLeaving ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Opening sign up...
              </>
            ) : (
              <>
                Create my own account
                <ArrowRight className="size-3.5" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
