import { Activity, ArrowDownToLine, ArrowUpFromLine, Gauge, Waves, type LucideIcon } from "lucide-react";

import type { Tier } from "@/lib/rating";

/**
 * Single source of truth for every measured metric: label, icon and colours.
 * The gauge, stat tiles, live chart, and progress steps all read from here,
 * so a colour or label changes in one place.
 *
 * - `text` / `dot`: Tailwind classes, darker in light mode for contrast on white.
 * - `ink`: theme-aware CSS variables (globals.css) for text gradients and chart strokes.
 * - `from` / `to` / `glow`: fixed hex for the gauge, which sits on its own orb in both themes.
 */
export const METRICS = {
  download: {
    label: "Download",
    icon: ArrowDownToLine,
    text: "text-cyan-600 dark:text-cyan-400",
    dot: "bg-cyan-500 dark:bg-cyan-400",
    ink: { from: "var(--m-download-from)", to: "var(--m-download-to)" },
    from: "#22d3ee",
    to: "#3b82f6",
    glow: "#06b6d4",
  },
  upload: {
    label: "Upload",
    icon: ArrowUpFromLine,
    text: "text-violet-600 dark:text-violet-400",
    dot: "bg-violet-500 dark:bg-violet-400",
    ink: { from: "var(--m-upload-from)", to: "var(--m-upload-to)" },
    from: "#a78bfa",
    to: "#d946ef",
    glow: "#8b5cf6",
  },
  ping: {
    label: "Ping",
    icon: Activity,
    text: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    ink: { from: "var(--m-ping-from)", to: "var(--m-ping-to)" },
    from: "#34d399",
    to: "#0ea5e9",
    glow: "#34d399",
  },
  loaded: {
    label: "Loaded ping",
    short: "Loaded",
    icon: Gauge,
    text: "text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500 dark:bg-amber-400",
    ink: { from: "var(--m-loaded-from)", to: "var(--m-loaded-to)" },
    from: "#fbbf24",
    to: "#f97316",
    glow: "#f59e0b",
  },
  jitter: {
    label: "Jitter",
    icon: Waves,
    text: "text-rose-600 dark:text-rose-400",
    dot: "bg-rose-500 dark:bg-rose-400",
    ink: { from: "var(--m-jitter-from)", to: "var(--m-jitter-to)" },
    from: "#fb7185",
    to: "#e11d48",
    glow: "#fb7185",
  },
} as const satisfies Record<string, { label: string; short?: string; icon: LucideIcon; text: string; dot: string; ink: { from: string; to: string }; from: string; to: string; glow: string }>;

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
