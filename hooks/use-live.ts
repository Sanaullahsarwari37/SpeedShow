"use client";

import { useEffect, useRef, useState } from "react";

/** Time constant of the easing: ~63 % of the way to the target in this many ms. */
const EASE_MS = 95;
const TEXT_INTERVAL_MS = 1000 / 30;

/**
 * Eases a displayed number towards its target with frame-rate-independent
 * exponential smoothing (identical feel on 60 Hz and 120 Hz screens).
 * Use it in the leaf component that shows the number, so only that
 * component re-renders each frame (not the whole page).
 */
export function useEased(target: number, live: boolean) {
  const [value, setValue] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (!live || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cur.current = target;
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const from = cur.current;
    let last = start;
    const step = (now: number) => {
      const elapsed = Math.max(0, now - start);
      // Use elapsed time even when a phone skips frames. Limit text paints,
      // while the SVG arc transitions independently at the display rate.
      if (elapsed >= 480 || Math.abs(target - cur.current) < 0.00005) {
        cur.current = target;
        setValue(target);
        return;
      }
      if (now - last >= TEXT_INTERVAL_MS - 1) {
        last = now;
        cur.current = target + (from - target) * Math.exp(-elapsed / EASE_MS);
        setValue(cur.current);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, live]);
  return live ? value : target;
}

export type Direction = "download" | "upload";
export interface SeriesPoint {
  phase: Direction;
  elapsedMs: number;
  mbps: number;
}
