"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const MIN_FOCUS_REFRESH_GAP_MS = 3_000;
const POLL_INTERVAL_MS = 15_000;

function isLivePollRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === "/dashboard") return true;
  if (pathname === "/dashboard/projects/new") return false;
  return /^\/dashboard\/projects\/[^/]+$/.test(pathname);
}

/**
 * Keeps /dashboard and /dashboard/projects/[id] fresh without manual reloads:
 * - Lightly polls `router.refresh()` every 15s while the tab is visible.
 * - Immediately refreshes (throttled) on window `focus` and `visibilitychange`.
 * - Always skips refreshing when an editor/settings form has unsaved edits.
 */
export function FocusRefresher() {
  const router = useRouter();
  const pathname = usePathname();
  const lastRefreshAtRef = useRef<number>(0);

  useEffect(() => {
    const canRefreshNow = () => {
      if (typeof document === "undefined") return false;
      if (document.visibilityState === "hidden") return false;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
      if (document.querySelector('[data-unsaved-dirty="true"]')) return false;
      return true;
    };

    function triggerRefresh(minGapMs: number) {
      if (!canRefreshNow()) return;
      const now = Date.now();
      if (now - lastRefreshAtRef.current < minGapMs) return;
      lastRefreshAtRef.current = now;
      router.refresh();
    }

    function handleFocus() {
      triggerRefresh(MIN_FOCUS_REFRESH_GAP_MS);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        triggerRefresh(MIN_FOCUS_REFRESH_GAP_MS);
      }
    }

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    let intervalId: ReturnType<typeof setInterval> | null = null;
    if (isLivePollRoute(pathname)) {
      intervalId = setInterval(() => {
        triggerRefresh(POLL_INTERVAL_MS - 1_000);
      }, POLL_INTERVAL_MS);
    }

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (intervalId !== null) clearInterval(intervalId);
    };
  }, [pathname, router]);

  return null;
}
