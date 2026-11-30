import { clsx, type ClassValue } from "clsx";
import type { CSSProperties } from "react";
import { twMerge } from "tailwind-merge";

/** Class-name helper (clsx + tailwind-merge). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/** ISO 3166-1 alpha-2 country code → flag emoji. */
export function flagEmoji(code: string | null | undefined): string {
  const up = code?.toUpperCase();
  if (!up || !/^[A-Z]{2}$/.test(up)) return "🌐";
  return String.fromCodePoint(...[...up].map((c) => 127397 + c.charCodeAt(0)));
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/** "Kabul Province" and "Kabul" name the same thing in a place label. */
const placeKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+(province|district|region|state|county|governorate|oblast|prefecture|municipality|city)$/, "")
    .trim();

/**
 * Join the parts of a place name, dropping repeats the way map apps do:
 * ["Kabul", "Kabul, Kabul Province", "Afghanistan"] → "Kabul, Afghanistan".
 * Parts that are already comma-joined are split first, so saved labels are cleaned too.
 */
export const joinParts = (parts: (string | null | undefined)[], sep = ", ") => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    for (const piece of (part ?? "").split(",")) {
      const p = piece.trim();
      const k = placeKey(p);
      if (!p || seen.has(k)) continue;
      seen.add(k);
      out.push(p);
    }
  }
  return out.join(sep);
};

/** Copy text to the clipboard; resolves false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Inline style that may also set CSS custom properties, e.g. `cssVars({ "--d": "1s", left: "10%" })`. */
export type CSSVars = CSSProperties & { [key: `--${string}`]: string | number | undefined };
export const cssVars = (style: CSSVars): CSSProperties => style;
