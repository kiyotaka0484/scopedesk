"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, FolderKanban, Settings } from "lucide-react";

import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Projects", icon: FolderKanban, exact: false },
  { href: "/dashboard/billing", label: "Billing", icon: CreditCard, exact: true },
  { href: "/dashboard/settings", label: "Settings", icon: Settings, exact: true },
] as const;

export function DashboardNavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Workspace navigation" className="hidden items-center gap-1 md:flex">
      {LINKS.map(({ href, label, icon: Icon, exact }) => {
        const active = exact
          ? pathname === href
          : pathname === href ||
            (pathname.startsWith("/dashboard/projects") && href === "/dashboard");

        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950",
            )}
          >
            <Icon className="size-3.5" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
