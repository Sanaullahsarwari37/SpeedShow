"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { copyText } from "@/lib/utils";

/** A unique id safe to use inside SVG `url(#…)` references. */
export function useSvgId(prefix = "s") {
  return prefix + useId().replace(/[^a-zA-Z0-9_-]/g, "");
}

export type FlashStatus = "done" | "failed" | null;

/** Short-lived button feedback ("Copied" / "Couldn't copy") that clears itself after `ms`. */
export function useFlash(ms = 1600) {
  const [status, setStatus] = useState<FlashStatus>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = useCallback(
    (next: Exclude<FlashStatus, null> = "done") => {
      setStatus(next);
      clearTimeout(timer.current);
      // Failures stay up a little longer so they can be read.
      timer.current = setTimeout(() => setStatus(null), next === "failed" ? ms * 2 : ms);
    },
    [ms],
  );
  return [status, flash] as const;
}

/** Copy to the clipboard and report whether it worked. */
export function useCopy(ms?: number) {
  const [status, flash] = useFlash(ms);
  const copy = useCallback(async (text: string) => flash((await copyText(text)) ? "done" : "failed"), [flash]);
  return [status, copy] as const;
}
