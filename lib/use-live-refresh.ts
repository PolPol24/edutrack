"use client";
import { useEffect, useRef } from "react";

/** Quiet refresh while visible, without overlapping requests or resetting forms. */
export function useLiveRefresh(refresh: () => Promise<void>, interval = 15000, enabled = true) {
  const callback = useRef(refresh);
  callback.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let running = false; let stopped = false;
    const run = async () => {
      if (stopped || running || document.hidden) return;
      running = true;
      try { await callback.current(); } catch { /* The owning page renders errors. */ }
      finally { running = false; }
    };
    const timer = window.setInterval(() => void run(), interval);
    window.addEventListener("focus", run); document.addEventListener("visibilitychange", run);
    return () => { stopped = true; clearInterval(timer); window.removeEventListener("focus", run); document.removeEventListener("visibilitychange", run); };
  }, [interval, enabled]);
}
