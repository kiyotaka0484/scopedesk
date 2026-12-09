"use client";

import Link from "next/link";
import { ArrowRight, Check, Sparkles } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FREE_MAX_ACTIVE_PROJECTS,
  FREE_MAX_CHANGE_ORDERS_PER_PROJECT,
  PRO_MONTHLY_PRICE_USD,
} from "@/lib/plans";

export type UpgradeReason = "projects" | "change_orders" | "branding";

const REASON_COPY: Record<UpgradeReason, { title: string; description: string }> = {
  projects: {
    title: "You've reached the Free plan project limit",
    description: `The Free plan includes up to ${FREE_MAX_ACTIVE_PROJECTS} active projects. Upgrade to ScopeDesk Pro for unlimited proposals, or mark a finished project as Completed.`,
  },
  change_orders: {
    title: "Free plan change-order limit reached",
    description: `The Free plan includes ${FREE_MAX_CHANGE_ORDERS_PER_PROJECT} change order per project. Upgrade to ScopeDesk Pro to send unlimited priced change orders.`,
  },
  branding: {
    title: "Custom portal branding is a Pro feature",
    description:
      "Upgrade to ScopeDesk Pro to customize the accent color on your shareable Client Approval Portals.",
  },
};

const PRO_HIGHLIGHTS = [
  "Unlimited active client proposals & projects",
  "Unlimited priced change orders per project",
  "Custom agency brand color on client portals",
  "AI Scope Drafter + priority support",
];

export function UpgradePlanModal({
  open,
  onOpenChange,
  reason = "projects",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason?: UpgradeReason;
}) {
  const copy = REASON_COPY[reason];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
            <Sparkles className="size-3" />
            ScopeDesk Pro · ${PRO_MONTHLY_PRICE_USD}/mo
          </div>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
          <p className="text-xs font-semibold text-zinc-900">Included with Pro</p>
          <ul className="mt-2.5 space-y-2 text-xs text-zinc-700">
            {PRO_HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Maybe later
          </Button>
          <Link
            href="/dashboard/billing"
            onClick={() => onOpenChange(false)}
            className={buttonVariants({ variant: "default", size: "default" })}
          >
            Go to Billing &amp; Upgrade
            <ArrowRight className="size-3.5" />
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
