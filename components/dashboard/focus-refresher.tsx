"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const MIN_REFRESH_GAP_MS = 3_000;

/**
 * Lightly refreshes the active dashboard route when the browser tab regains
 * focus or becomes visible, so client signatures or change-order decisions made
 * in another tab appear without a manual reload. Skips refreshing when an
 * editor form currently has unsaved changes.
 */
export function FocusRefresher() {
  const router = useRouter();
  const lastRefreshAtRef = useRef<number>(0);

  useEffect(() => {
    function maybeRefresh() {
      if (typeof document === "undefined") return;
      if (document.visibilityState === "hidden") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (document.querySelector('[data-unsaved-dirty="true"]')) return;

      const now = Date.now();
      if (now - lastRefreshAtRef.current < MIN_REFRESH_GAP_MS) return;
      lastRefreshAtRef.current = now;
      router.refresh();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        maybeRefresh();
      }
    }

    window.addEventListener("focus", maybeRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", maybeRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [router]);

  return null;
}
