"use client";

import Link from "next/link";
import { useTransition } from "react";
import { ChevronDown, CreditCard, ExternalLink, LogOut, Settings } from "lucide-react";

import { signOutAction } from "@/app/dashboard/actions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initials } from "@/lib/format";
import type { PlanTier } from "@/types/database";

export function UserMenu({
  fullName,
  agencyName,
  email,
  planTier,
  isDemo = false,
}: {
  fullName: string | null;
  agencyName: string | null;
  email: string;
  planTier: PlanTier;
  isDemo?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const displayName = agencyName || fullName || email || "Workspace";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-8 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2 text-sm font-medium text-zinc-900 shadow-2xs transition-colors outline-none hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-ring">
        <Avatar className="size-5">
          <AvatarFallback className="bg-primary/10 text-[10px] font-semibold text-primary">
            {initials(displayName)}
          </AvatarFallback>
        </Avatar>
        <span className="hidden max-w-36 truncate sm:inline">{displayName}</span>
        <ChevronDown className="size-3.5 text-zinc-400" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-1 px-2 py-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-zinc-950">{displayName}</span>
              <Badge
                variant="outline"
                className="border-indigo-200 bg-indigo-50 text-[10px] font-semibold text-indigo-700 uppercase"
              >
                {planTier}
              </Badge>
            </div>
            {(isDemo || email) && (
              <span className="truncate text-xs font-normal text-zinc-500">
                {isDemo ? "Demo sandbox session" : email}
              </span>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem render={<Link href="/dashboard/billing" />}>
          <CreditCard className="size-3.5" />
          Billing &amp; plan
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link href="/dashboard/settings" />}>
          <Settings className="size-3.5" />
          Agency settings
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link href="/" />}>
          <ExternalLink className="size-3.5" />
          Marketing homepage
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          disabled={isPending}
          onClick={() => startTransition(() => signOutAction())}
        >
          <LogOut className="size-3.5" />
          {isPending ? "Signing out..." : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
