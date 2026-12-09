"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  CreditCard,
  ExternalLink,
  FolderKanban,
  Menu,
  Plus,
  Settings,
  X,
} from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Projects", icon: FolderKanban, exact: false },
  { href: "/dashboard/projects/new", label: "New Proposal", icon: Plus, exact: true },
  { href: "/dashboard/billing", label: "Billing & Plan", icon: CreditCard, exact: true },
  { href: "/dashboard/settings", label: "Agency Settings", icon: Settings, exact: true },
] as const;

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="md:hidden">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Open navigation menu"
        onClick={() => setOpen(true)}
      >
        <Menu className="size-4" />
      </Button>

      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/25 backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
          <DialogPrimitive.Popup className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-zinc-200 bg-white p-5 shadow-xl outline-none data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <Logo href="/dashboard" />
              <DialogPrimitive.Close
                render={
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Close menu" />
                }
              >
                <X className="size-4" />
              </DialogPrimitive.Close>
            </div>

            <nav aria-label="Mobile workspace navigation" className="mt-4 flex flex-1 flex-col gap-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
                const active = exact
                  ? pathname === href
                  : pathname === href ||
                    (href === "/dashboard" &&
                      pathname.startsWith("/dashboard/projects") &&
                      pathname !== "/dashboard/projects/new");

                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors",
                      active
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950",
                    )}
                  >
                    <Icon className="size-4" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-zinc-100 pt-4">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
              >
                <ExternalLink className="size-3.5" />
                Marketing homepage
              </Link>
            </div>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
