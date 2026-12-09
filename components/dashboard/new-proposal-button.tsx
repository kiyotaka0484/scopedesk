"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";

import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { Button, buttonVariants } from "@/components/ui/button";

export function NewProposalButton({ atProjectLimit }: { atProjectLimit: boolean }) {
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  if (!atProjectLimit) {
    return (
      <Link
        href="/dashboard/projects/new"
        className={buttonVariants({ variant: "default", size: "sm" })}
      >
        <Plus className="size-3.5" />
        New Proposal
      </Link>
    );
  }

  return (
    <>
      <Button type="button" size="sm" onClick={() => setUpgradeOpen(true)}>
        <Plus className="size-3.5" />
        New Proposal
      </Button>
      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="projects"
      />
    </>
  );
}
