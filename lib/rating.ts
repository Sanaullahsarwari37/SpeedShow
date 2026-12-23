import type { SpeedMetrics } from "@/lib/types";
import type { Tone } from "@/lib/theme";

export type Tier = "slow" | "fair" | "good" | "great" | "excellent";

export interface Rating {
  tier: Tier;
  label: string;
  /** One sentence on what this connection handles comfortably. */
  blurb: string;
}

export function rateConnection({ download, latency, loadedDown, loadedUp, upload, jitter }: Pick<SpeedMetrics, "download" | "latency" | "loadedDown" | "loadedUp"> & Partial<Pick<SpeedMetrics, "upload" | "jitter">>): Rating {
  const d = download ?? 0;
  const base: Rating =
    d >= 500
      ? { tier: "excellent", label: "Excellent", blurb: "Handles 8K streams, huge downloads and dozens of devices at once." }
      : d >= 100
        ? { tier: "excellent", label: "Very fast", blurb: "4K on several screens, fast downloads and a busy household." }
        : d >= 50
          ? { tier: "great", label: "Fast", blurb: "Enough download capacity for two 4K streams." }
          : d >= 25
            ? { tier: "good", label: "Good", blurb: "One 4K stream or several HD streams at once." }
            : d >= 8
              ? { tier: "fair", label: "Fair", blurb: "HD video should work. Large downloads may take a while." }
              : { tier: "slow", label: "Slow", blurb: "Video may buffer. Try lowering the resolution." };

  const warnings: string[] = [];
  if (latency != null && latency > 150) warnings.push("High ping can delay calls and games.");
  // A fast line with heavy bufferbloat still feels laggy in calls and games.
  const bloat = Math.max(loadedDown ?? 0, loadedUp ?? 0) - (latency ?? Infinity);
  if (bloat > 100) warnings.push("Latency rises under load and can cause lag.");
  if (upload != null && upload < 3) warnings.push("Limited upload may affect video calls.");
  if (jitter != null && jitter > 30) warnings.push("Timing varies between requests.");
  if (!warnings.length) return base;
  return { ...base, label: base.label + " download", blurb: [base.blurb, ...warnings].join(" ") };
}

/**
 * Bufferbloat grade from how much latency rises under load (loaded − idle),
 * using the common A+…F bands (as popularised by the Waveform test).
 */
export function bufferbloatGrade(idle: number | null, loaded: number | null): { grade: string; tone: Tone } | null {
  if (idle == null || loaded == null) return null;
  const rise = Math.max(0, loaded - idle);
  if (rise < 5) return { grade: "A+", tone: "success" };
  if (rise < 30) return { grade: "A", tone: "success" };
  if (rise < 60) return { grade: "B", tone: "info" };
  if (rise < 200) return { grade: "C", tone: "warning" };
  if (rise < 400) return { grade: "D", tone: "danger" };
  return { grade: "F", tone: "danger" };
}

export type Readiness = "yes" | "limited" | "no";

/**
 * Comfortable ("yes") and minimum ("limited") requirements per activity, per device.
 * Typical figures published by streaming, video-call and gaming services: download/upload in Mbps, ping in ms.
 */
const ACTIVITIES = [
  { id: "browse", label: "Browsing", good: { down: 5, up: 1 }, min: { down: 1, up: 0.5 } },
  { id: "hd", label: "HD video", good: { down: 8 }, min: { down: 5 } },
  { id: "4k", label: "4K video", good: { down: 25 }, min: { down: 15 } },
  { id: "calls", label: "Video calls", good: { down: 4, up: 4, ping: 100 }, min: { down: 3, up: 3, ping: 150 } },
  { id: "gaming", label: "Gaming", good: { down: 10, up: 3, ping: 50 }, min: { down: 5, up: 2, ping: 80 } },
  { id: "stream", label: "Live streaming", good: { up: 10, ping: 100 }, min: { up: 6, ping: 150 } },
] as const;

export type ActivityId = (typeof ACTIVITIES)[number]["id"];

type Need = { down?: number; up?: number; ping?: number };
const meets = (n: Need, d: number, u: number, p: number | null) =>
  (n.down == null || d >= n.down) && (n.up == null || u >= n.up) && (n.ping == null || (p != null && p <= n.ping));

/** What this result comfortably handles, handles with limits, or doesn't. */
export function readiness({ download, upload, latency }: Pick<SpeedMetrics, "download" | "upload" | "latency">) {
  const d = download ?? 0;
  const u = upload ?? 0;
  return ACTIVITIES.map((a) => ({
    id: a.id as ActivityId,
    label: a.label,
    status: (meets(a.good, d, u, latency) ? "yes" : meets(a.min, d, u, latency) ? "limited" : "no") as Readiness,
  }));
}
