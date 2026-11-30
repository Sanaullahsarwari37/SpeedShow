"use client";

import * as React from "react";

import { useEased } from "@/hooks/use-live";
import { useSvgId } from "@/hooks/use-ui";
import { formatMs, formatRate, type RateUnit } from "@/lib/format";
import type { Phase } from "@/lib/speedtest";
import { METRICS } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Speedometer in the industry-standard layout: a 270° dial whose scale
 * (0 · 1 · 5 · 10 · 20 · 30 · 50 · 75 · 100 · 250 · 500 · 1000 Mbps) gives every step the
 * same angle, so slow and fast lines both get room. A needle points at the live speed,
 * the arc fills behind it, and the digital readout sits in the open bottom of the dial.
 * Above 1 Gbps the scale switches to a multi-gig range (up to 10 Gbps).
 */

const CX = 200;
const CY = 200;
const R = 164; // arc centre line
const START = 135; // degrees, 0 = east, clockwise
const SWEEP = 270;
const NEEDLE = 122;

const STD = [0, 1, 5, 10, 20, 30, 50, 75, 100, 250, 500, 1000];
const GIG = [0, 10, 50, 100, 250, 500, 1000, 2500, 5000, 7500, 10000];

/** Value → 0..1 along the dial: equal angle per scale step, linear inside a step. */
function toFraction(mbps: number, scale: number[]) {
  if (!Number.isFinite(mbps) || mbps <= 0) return 0;
  const steps = scale.length - 1;
  for (let i = 1; i < scale.length; i++) {
    if (mbps <= scale[i]) return (i - 1 + (mbps - scale[i - 1]) / (scale[i] - scale[i - 1])) / steps;
  }
  return 1;
}

const polar = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
};
const ARC = (() => {
  const s = polar(R, START);
  const e = polar(R, START + SWEEP);
  return `M ${s.x} ${s.y} A ${R} ${R} 0 1 1 ${e.x} ${e.y}`;
})();
const scaleLabel = (v: number) => (v >= 1000 ? `${v / 1000}G` : String(v));

/** Major ticks with labels at each scale step, four minor ticks between. */
function ticks(scale: number[]) {
  const steps = scale.length - 1;
  const out: { f: number; major: boolean; label?: string }[] = [];
  for (let i = 0; i <= steps * 5; i++) {
    const major = i % 5 === 0;
    out.push({ f: i / (steps * 5), major, label: major ? scaleLabel(scale[i / 5]) : undefined });
  }
  return out;
}
const TICKS = { std: ticks(STD), gig: ticks(GIG) };

const IDLE = { from: "#22d3ee", to: "#6366f1", glow: "#6366f1" };
const ERROR = { from: "#fb7185", to: "#e11d48", glow: "#fb7185" };
const STYLE: Record<Phase, { from: string; to: string; glow: string; label: string }> = {
  idle: { ...IDLE, label: "Ready" },
  download: { ...METRICS.download, label: METRICS.download.label },
  latency: { ...METRICS.ping, label: METRICS.ping.label },
  upload: { ...METRICS.upload, label: METRICS.upload.label },
  done: { ...METRICS.download, label: METRICS.download.label },
  error: { ...ERROR, label: "Error" },
};

interface Props {
  /** Target speed (Mbps); the gauge eases towards it itself. */
  mbps: number;
  /** Show the readout in Mbps ("bits") or MB/s ("bytes"); the dial scale stays in Mbps. */
  unit?: RateUnit;
  phase: Phase;
  latency: number | null;
  className?: string;
}

export const SpeedGauge = React.memo(function SpeedGauge({ mbps, phase, latency, unit: rateUnit = "bits", className }: Props) {
  const eased = useEased(mbps);
  const s = STYLE[phase];
  const ping = phase === "latency";

  // Multi-gig range once a test passes 1 Gbps; back to the standard dial for the next test.
  const [gig, setGig] = React.useState(false);
  if (!gig && eased > 1000) setGig(true);
  if (gig && phase === "idle") setGig(false);
  const scale = gig ? GIG : STD;

  const { value, unit } = ping ? { value: formatMs(latency), unit: "ms" } : formatRate(eased, rateUnit);
  const fraction = ping ? 0 : toFraction(eased, scale);
  const active = phase === "latency" || phase === "download" || phase === "upload";
  const angle = START + SWEEP * fraction;
  const id = useSvgId("g");

  return (
    <div className={cn("relative mx-auto aspect-square w-full max-w-84", className)}>
      <div aria-hidden="true" className="absolute inset-[6%] rounded-full opacity-35" style={{ background: `radial-gradient(circle, ${s.glow}40 0%, ${s.glow}12 45%, transparent 70%)` }} />

      <svg viewBox="0 0 400 400" className="relative size-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}a`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={s.from} />
            <stop offset="100%" stopColor={s.to} />
          </linearGradient>
          <radialGradient id={`${id}face`} cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.06" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.015" />
          </radialGradient>
          <linearGradient id={`${id}n`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={s.from} stopOpacity="0.15" />
            <stop offset="70%" stopColor={s.from} />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
        </defs>

        {/* Dial face and bezel */}
        <circle cx={CX} cy={CY} r={R + 22} fill={`url(#${id}face)`} />
        <circle cx={CX} cy={CY} r={R + 22} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1.5" />

        {/* Track, then the lit part (a wide faint stroke underneath acts as the glow) */}
        <path d={ARC} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="16" />
        {fraction > 0 ? (
          <>
            <path d={ARC} pathLength={1000} fill="none" stroke={`url(#${id}a)`} strokeOpacity="0.22" strokeWidth="30" strokeDasharray={`${fraction * 1000} 1000`} />
            <path d={ARC} pathLength={1000} fill="none" stroke={`url(#${id}a)`} strokeWidth="16" strokeDasharray={`${fraction * 1000} 1000`} />
          </>
        ) : null}

        {/* Scale */}
        {TICKS[gig ? "gig" : "std"].map((t, i) => {
          const deg = START + SWEEP * t.f;
          const lit = fraction > 0 && fraction + 0.001 >= t.f;
          const a = polar(R - 13, deg);
          const b = polar(R - (t.major ? 25 : 19), deg);
          const l = polar(R - 40, deg);
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={lit ? s.glow : "currentColor"} strokeOpacity={lit ? 0.95 : t.major ? 0.55 : 0.25} strokeWidth={t.major ? 2.2 : 1.2} strokeLinecap="round" />
              {t.label ? (
                <text x={l.x} y={l.y} textAnchor="middle" dominantBaseline="central" fill="currentColor" fillOpacity={lit ? 0.95 : 0.6} fontSize="12.5" fontWeight={lit ? 600 : 500} className="font-mono tabular-nums">
                  {t.label}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* Needle: tapered, pivoting on a capped hub */}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px`, transformBox: "view-box" }}>
          <path d={`M ${CX - 16} ${CY - 5} L ${CX + NEEDLE} ${CY - 1.4} Q ${CX + NEEDLE + 3} ${CY} ${CX + NEEDLE} ${CY + 1.4} L ${CX - 16} ${CY + 5} Z`} fill={`url(#${id}n)`} />
          <path d={`M ${CX} ${CY - 1} L ${CX + NEEDLE} ${CY - 0.5} L ${CX + NEEDLE} ${CY + 0.5} L ${CX} ${CY + 1} Z`} fill="#fff" fillOpacity="0.7" />
        </g>
        <circle cx={CX} cy={CY} r="15" className="fill-surface" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
        <circle cx={CX} cy={CY} r="6" fill={s.glow} fillOpacity={active ? 1 : 0.6} />

      </svg>

      {/* Digital readout in the open bottom of the dial; re-keyed per stage so it glides in on each switch. */}
      <div key={phase} className="swap-in pointer-events-none absolute inset-x-0 bottom-[4%] flex flex-col items-center text-foreground" aria-hidden="true">
        <span className="flex items-center gap-1.5 text-[0.68rem] font-semibold tracking-[0.18em] uppercase opacity-75">
          <span className={cn("size-1.5 rounded-full", active && "animate-pulse")} style={{ background: s.glow }} />
          {s.label}
        </span>
        <span className="font-mono text-[2.4rem] leading-tight font-semibold tracking-tight tabular-nums sm:text-5xl">{value}</span>
        <span className="text-xs font-medium tracking-wide opacity-75">{unit}</span>
      </div>
    </div>
  );
});
