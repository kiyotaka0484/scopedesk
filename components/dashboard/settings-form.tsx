"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertTriangle, Check, Loader2, Palette, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { updateProfileSettingsAction } from "@/app/dashboard/actions";
import { UpgradePlanModal } from "@/components/billing/upgrade-plan-modal";
import { ProjectStatusBadge } from "@/components/project/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_BRAND_COLOR, isProPlan } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { SUPPORTED_CURRENCIES, type FieldErrors } from "@/lib/validations";
import type { PlanTier } from "@/types/database";

const COLOR_SWATCHES = [
  { name: "Indigo", hex: "#4f46e5" },
  { name: "Emerald", hex: "#059669" },
  { name: "Slate", hex: "#0f172a" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Teal", hex: "#0d9488" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Rose", hex: "#e11d48" },
  { name: "Amber", hex: "#d97706" },
] as const;

export function SettingsForm({
  initial,
}: {
  initial: {
    fullName: string;
    agencyName: string;
    currency: string;
    brandColor: string;
    email: string;
    planTier: PlanTier;
  };
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initial.fullName);
  const [agencyName, setAgencyName] = useState(initial.agencyName);
  const [currency, setCurrency] = useState(initial.currency);
  const [brandColor, setBrandColor] = useState(initial.brandColor || DEFAULT_BRAND_COLOR);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        fullName,
        agencyName,
        currency,
        brandColor,
      }),
    [fullName, agencyName, currency, brandColor],
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => currentSnapshot);
  const bypassUnsavedGuardRef = useRef(false);
  const isDirty = currentSnapshot !== savedSnapshot;

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (bypassUnsavedGuardRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!isDirty) return;
    function handleDocumentClick(e: MouseEvent) {
      if (bypassUnsavedGuardRef.current) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const hrefAttr = anchor.getAttribute("href");
      if (!hrefAttr || hrefAttr.startsWith("#")) return;

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (nextUrl.origin !== window.location.origin) return;
      const currentUrl = new URL(window.location.href);
      if (nextUrl.pathname === currentUrl.pathname && nextUrl.search === currentUrl.search) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      setPendingNavHref(`${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    }

    document.addEventListener("click", handleDocumentClick, true);
    return () => document.removeEventListener("click", handleDocumentClick, true);
  }, [isDirty]);

  const isPro = isProPlan(initial.planTier);
  const previewBrandColor = /^#[0-9A-Fa-f]{6}$/.test(brandColor)
    ? brandColor
    : DEFAULT_BRAND_COLOR;
  const previewTitle = agencyName.trim() || fullName.trim() || "Your Agency";

  function clearFieldError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleSelectColor(nextColor: string) {
    if (!isPro && nextColor.toLowerCase() !== DEFAULT_BRAND_COLOR) {
      setUpgradeOpen(true);
      return;
    }
    setBrandColor(nextColor);
    clearFieldError("brandColor");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});

    startTransition(async () => {
      const res = await updateProfileSettingsAction({
        fullName,
        agencyName,
        currency: currency as (typeof SUPPORTED_CURRENCIES)[number],
        brandColor,
      });

      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        if (res.code === "PLAN_LIMIT_BRANDING") setUpgradeOpen(true);
        toast.error(res.error ?? "Could not save settings.");
        return;
      }

      bypassUnsavedGuardRef.current = true;
      setSavedSnapshot(currentSnapshot);
      router.refresh();
      toast.success("Agency settings saved. Client portals updated.");
      bypassUnsavedGuardRef.current = false;
    });
  }

  return (
    <div
      data-unsaved-dirty={isDirty ? "true" : undefined}
      className="grid gap-6 lg:grid-cols-[1fr_340px]"
    >
      <UpgradePlanModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        reason="branding"
      />
      <Dialog
        open={pendingNavHref !== null}
        onOpenChange={(open) => {
          if (!open) setPendingNavHref(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              Leave without saving?
            </DialogTitle>
            <DialogDescription>
              You have unsaved changes to your agency settings. If you leave now, your edits will be
              lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingNavHref(null)}>
              Stay on page
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const target = pendingNavHref;
                bypassUnsavedGuardRef.current = true;
                setPendingNavHref(null);
                if (target) router.push(target);
              }}
            >
              Discard changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Card className="border-zinc-200/90 bg-white shadow-2xs">
        <CardHeader className="border-b border-zinc-100 pb-4">
          <CardTitle className="text-base font-semibold text-zinc-950">
            Agency Profile &amp; Branding
          </CardTitle>
          <CardDescription>
            Customize how your studio appears on shareable client approval portals.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="settings-full-name">Your full name</Label>
                <Input
                  id="settings-full-name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearFieldError("fullName");
                  }}
                  placeholder="Alex Rivera"
                  required
                  minLength={2}
                  maxLength={120}
                  aria-invalid={Boolean(fieldErrors.fullName)}
                />
                {fieldErrors.fullName?.[0] && (
                  <p className="text-xs text-destructive">{fieldErrors.fullName[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-agency-name">Agency or studio name</Label>
                <Input
                  id="settings-agency-name"
                  value={agencyName}
                  onChange={(e) => {
                    setAgencyName(e.target.value);
                    clearFieldError("agencyName");
                  }}
                  placeholder="Northstar Studio"
                  maxLength={120}
                  aria-invalid={Boolean(fieldErrors.agencyName)}
                />
                {fieldErrors.agencyName?.[0] && (
                  <p className="text-xs text-destructive">{fieldErrors.agencyName[0]}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="settings-currency">Default proposal currency</Label>
                <select
                  id="settings-currency"
                  value={currency}
                  onChange={(e) => {
                    setCurrency(e.target.value);
                    clearFieldError("currency");
                  }}
                  className="flex h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {SUPPORTED_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
                {fieldErrors.currency?.[0] && (
                  <p className="text-xs text-destructive">{fieldErrors.currency[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Account email &amp; plan</Label>
                <div className="flex h-8 items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-600">
                  <span className="truncate">{initial.email}</span>
                  <span className="ml-2 shrink-0 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 uppercase">
                    {initial.planTier}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="settings-brand-color" className="flex items-center gap-1.5">
                  <Palette className="size-3.5 text-zinc-500" />
                  Portal brand accent color
                </Label>
                {!isPro && (
                  <Badge
                    variant="outline"
                    className="border-indigo-200 bg-indigo-50 text-[10px] font-medium text-indigo-700"
                  >
                    Pro feature
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {COLOR_SWATCHES.map((swatch) => {
                  const selected = brandColor.toLowerCase() === swatch.hex.toLowerCase();
                  const lockedProSwatch = !isPro && swatch.hex.toLowerCase() !== DEFAULT_BRAND_COLOR;
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={lockedProSwatch ? `${swatch.name} (Pro feature)` : swatch.name}
                      aria-label={`Select ${swatch.name} (${swatch.hex})${lockedProSwatch ? " — Pro feature" : ""}`}
                      onClick={() => handleSelectColor(swatch.hex)}
                      className={cn(
                        "flex size-8 items-center justify-center rounded-lg border transition-transform hover:scale-105",
                        selected ? "border-zinc-950 ring-2 ring-zinc-950/20" : "border-zinc-200",
                      )}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {selected && <Check className="size-3.5 text-white" />}
                    </button>
                  );
                })}

                <div className="ml-1 flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1">
                  <input
                    type="color"
                    aria-label="Custom brand color picker"
                    value={previewBrandColor}
                    onChange={(e) => handleSelectColor(e.target.value)}
                    className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <Input
                    id="settings-brand-color"
                    value={brandColor}
                    onChange={(e) => handleSelectColor(e.target.value)}
                    placeholder="#4f46e5"
                    maxLength={7}
                    className="h-6 w-20 border-0 bg-transparent px-1 font-mono text-xs shadow-none focus-visible:ring-0"
                    aria-invalid={Boolean(fieldErrors.brandColor)}
                  />
                </div>
              </div>
              {!isPro && (
                <p className="text-[11px] text-zinc-500">
                  Free workspaces use ScopeDesk Indigo (#4f46e5). Custom colors unlock on Pro.
                </p>
              )}
              {fieldErrors.brandColor?.[0] && (
                <p className="text-xs text-destructive">{fieldErrors.brandColor[0]}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
              <div>
                {isDirty && (
                  <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-50 text-[11px] font-medium text-amber-800"
                  >
                    Unsaved changes
                  </Badge>
                )}
              </div>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Saving changes...
                  </>
                ) : (
                  "Save agency settings"
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Live Client Portal Branding Preview */}
      <div className="space-y-3">
        <Card className="overflow-hidden border-zinc-200/90 bg-white shadow-2xs">
          <div className="h-1.5 w-full transition-colors" style={{ backgroundColor: previewBrandColor }} />
          <CardHeader className="border-b border-zinc-100 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full transition-colors"
                  style={{ backgroundColor: previewBrandColor }}
                />
                <span className="truncate text-sm font-semibold text-zinc-950">
                  {previewTitle}
                </span>
              </div>
              <ProjectStatusBadge status="sent" />
            </div>
            <CardDescription className="text-xs">
              Live preview of your client portal header
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-4 text-xs text-zinc-600">
            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3">
              <p className="text-[11px] font-medium text-zinc-500 uppercase">Prepared for client</p>
              <p className="mt-0.5 text-sm font-semibold text-zinc-950">Sample Project Proposal</p>
              <p className="tabular mt-2 text-base font-semibold text-zinc-950">
                12,500.00 {currency}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Sparkles className="size-3 text-primary" />
              Changes appear immediately on every shared <code className="font-mono">/p/...</code>{" "}
              link.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
