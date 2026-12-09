"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Guards against losing unsaved form edits via browser tab close/reload
 * (`beforeunload`) or same-origin in-app `<a href>` navigation.
 */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);
  const bypassGuardRef = useRef(false);

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (bypassGuardRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!isDirty) return;
    function handleDocumentClick(e: MouseEvent) {
      if (bypassGuardRef.current) return;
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

  return {
    pendingNavHref,
    clearPendingNav: () => setPendingNavHref(null),
    setBypassGuard: (bypass: boolean) => {
      bypassGuardRef.current = bypass;
    },
  };
}
