import { Activity, ArrowDownToLine, ArrowUpFromLine, Gauge, Waves, type LucideIcon } from "lucide-react";

import type { Tier } from "@/lib/rating";

/** Charts and icons use the same theme variables in both color schemes. */
export const METRICS = {
  download: {
    label: "Download", icon: ArrowDownToLine, text: "text-download",
    ink: { from: "var(--m-download-from)", to: "var(--m-download-to)" },
  },
  upload: {
    label: "Upload", icon: ArrowUpFromLine, text: "text-upload",
    ink: { from: "var(--m-upload-from)", to: "var(--m-upload-to)" },
  },
  ping: { label: "Ping", icon: Activity, text: "text-ping" },
  loaded: { label: "Loaded ping", short: "Loaded", icon: Gauge, text: "text-loaded" },
  jitter: { label: "Jitter", icon: Waves, text: "text-jitter" },
} as const satisfies Record<string, {
  label: string;
  short?: string;
  icon: LucideIcon;
  text: string;
  ink?: { from: string; to: string };
}>;

export type MetricKey = keyof typeof METRICS;

/** Rating badge tones. */
export const TIER_TONE: Record<Tier, Tone> = { slow: "danger", fair: "warning", good: "info", great: "success", excellent: "success" };

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "sky";

export const TONES: Record<Tone, string> = {
  neutral: "border-border bg-muted text-muted-foreground",
  info: "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300",
  success: "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  warning: "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  danger: "border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  /** For use on dark/sky surfaces regardless of theme. */
  sky: "border-white/15 bg-white/15 text-white",
};
