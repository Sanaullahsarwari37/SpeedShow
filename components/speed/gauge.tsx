"use client";

import * as React from "react";

import { useEased } from "@/hooks/use-live";
import { useSvgId } from "@/hooks/use-ui";
import { formatRate, type RateUnit } from "@/lib/format";
import type { Phase } from "@/lib/speedtest";
import { METRICS } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Speedometer in the industry-standard layout: a 270° dial whose scale
 * (0 · 1 · 5 · 10 · 20 · 30 · 50 · 75 · 100 · 250 · 500 · 1000 Mbps) gives every step the
 * same angle, so slow and fast lines both get room. Drawn as a real instrument: brushed-metal
 * bezel, dark dial face under glass, a tapered needle with a shadow on a metal hub, the lit arc
 * behind the needle and a digital readout in the open bottom of the dial.
 * Above 1 Gbps the scale switches to a multi-gig range (up to 10 Gbps).
 */

const CX = 200;
const CY = 200;
const R = 164; // arc centre line
const START = 135; // degrees, 0 = east, clockwise
const SWEEP = 270;
const NEEDLE = 114;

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
  latency: { ...METRICS.download, label: "Connecting" },
  download: { ...METRICS.download, label: METRICS.download.label },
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
  className?: string;
}

const needlePath = (len: number) => `M ${CX - 22} ${CY - 4.5} L ${CX + len} ${CY - 1.2} Q ${CX + len + 3} ${CY} ${CX + len} ${CY + 1.2} L ${CX - 22} ${CY + 4.5} Z`;

export const SpeedGauge = React.memo(function SpeedGauge({ mbps, phase, unit: rateUnit = "bits", className }: Props) {
  const eased = useEased(mbps);
  const s = STYLE[phase];

  // Multi-gig range once a test passes 1 Gbps; back to the standard dial for the next test.
  const [gig, setGig] = React.useState(false);
  if (!gig && eased > 1000) setGig(true);
  if (gig && phase === "idle") setGig(false);
  const scale = gig ? GIG : STD;

  const { value, unit } = formatRate(phase === "latency" ? 0 : eased, rateUnit);
  const fraction = phase === "latency" ? 0 : toFraction(eased, scale);
  const active = phase === "latency" || phase === "download" || phase === "upload";
  const angle = START + SWEEP * fraction;
  const id = useSvgId("g");

  return (
    <div className={cn("relative mx-auto aspect-square w-full max-w-84", className)}>
      <div aria-hidden="true" className="absolute -inset-[3%] rounded-full opacity-40" style={{ background: `radial-gradient(circle, ${s.glow}38 0%, ${s.glow}10 50%, transparent 70%)` }} />

      <svg viewBox="0 0 400 400" className="relative size-full overflow-visible drop-shadow-[0_18px_30px_rgba(0,0,0,0.35)]" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}a`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={s.from} />
            <stop offset="100%" stopColor={s.to} />
          </linearGradient>
          {/* Brushed-metal bezel, lit from above */}
          <linearGradient id={`${id}bz`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor="#f8fafc" />
            <stop offset="0.28" stopColor="#a3adbd" />
            <stop offset="0.55" stopColor="#4b5565" />
            <stop offset="0.8" stopColor="#1e2430" />
            <stop offset="1" stopColor="#5d6676" />
          </linearGradient>
          <linearGradient id={`${id}bz2`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#cbd5e1" />
            <stop offset="0.5" stopColor="#334155" />
            <stop offset="1" stopColor="#0f141c" />
          </linearGradient>
          <radialGradient id={`${id}face`} cx="50%" cy="45%" r="55%">
            <stop offset="0" stopColor="#1d2738" />
            <stop offset="0.7" stopColor="#0d121c" />
            <stop offset="1" stopColor="#05070c" />
          </radialGradient>
          <linearGradient id={`${id}glass`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.13" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}n`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="45%" stopColor={s.from} />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
          <radialGradient id={`${id}hub`} cx="38%" cy="32%" r="75%">
            <stop offset="0" stopColor="#f8fafc" />
            <stop offset="0.45" stopColor="#94a3b8" />
            <stop offset="1" stopColor="#1e293b" />
          </radialGradient>
          <filter id={`${id}sh`} x="-20%" y="-60%" width="140%" height="220%">
            <feDropShadow dx="2.5" dy="4" stdDeviation="2.5" floodColor="#000" floodOpacity="0.55" />
          </filter>
          <clipPath id={`${id}fc`}>
            <circle cx={CX} cy={CY} r={R + 20} />
          </clipPath>
        </defs>

        {/* Bezel (outer polished ring, inner chamfer), then the dial face */}
        <circle cx={CX} cy={CY} r={R + 34} fill={`url(#${id}bz)`} />
        <circle cx={CX} cy={CY} r={R + 27} fill={`url(#${id}bz2)`} />
        <circle cx={CX} cy={CY} r={R + 22} fill="#05070b" />
        <circle cx={CX} cy={CY} r={R + 20} fill={`url(#${id}face)`} />
        <circle cx={CX} cy={CY} r={R + 18} fill="none" stroke="#000" strokeOpacity="0.55" strokeWidth="5" />

        {/* Track and the lit arc (a wide faint stroke underneath is its glow) */}
        <path d={ARC} fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="12" />
        {fraction > 0 ? (
          <>
            <path d={ARC} pathLength={1000} fill="none" stroke={`url(#${id}a)`} strokeOpacity="0.28" strokeWidth="26" strokeDasharray={`${fraction * 1000} 1000`} />
            <path d={ARC} pathLength={1000} fill="none" stroke={`url(#${id}a)`} strokeWidth="12" strokeDasharray={`${fraction * 1000} 1000`} />
          </>
        ) : null}

        {/* Scale */}
        {TICKS[gig ? "gig" : "std"].map((t, i) => {
          const deg = START + SWEEP * t.f;
          const lit = fraction > 0 && fraction + 0.001 >= t.f;
          const a = polar(R - 10, deg);
          const b = polar(R - (t.major ? 24 : 17), deg);
          const l = polar(R - 39, deg);
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={lit ? s.glow : "#e2e8f0"} strokeOpacity={lit ? 1 : t.major ? 0.75 : 0.3} strokeWidth={t.major ? 2.4 : 1.2} strokeLinecap="round" />
              {t.label ? (
                <text x={l.x} y={l.y} textAnchor="middle" dominantBaseline="central" fill="#f1f5f9" fillOpacity={lit ? 1 : 0.7} fontSize="13" fontWeight={lit ? 700 : 500} className="font-mono tabular-nums">
                  {t.label}
                </text>
              ) : null}
            </g>
          );
        })}
        <text x={CX} y={CY - 52} textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="600" letterSpacing="2.5">
          {gig ? "MBPS · MULTI-GIG" : "MBPS"}
        </text>

        {/* Needle with its shadow, pivoting on a metal hub */}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px`, transformBox: "view-box" }} filter={`url(#${id}sh)`}>
          <path d={needlePath(NEEDLE)} fill={`url(#${id}n)`} />
          <path d={`M ${CX} ${CY - 0.8} L ${CX + NEEDLE - 4} ${CY - 0.4} L ${CX + NEEDLE - 4} ${CY + 0.4} L ${CX} ${CY + 0.8} Z`} fill="#fff" fillOpacity="0.85" />
        </g>
        <circle cx={CX} cy={CY} r="17" fill={`url(#${id}hub)`} stroke="#0b0f16" strokeWidth="1.5" />
        <circle cx={CX} cy={CY} r="6.5" fill={s.glow} fillOpacity={active ? 1 : 0.7} stroke="#0b0f16" strokeOpacity="0.6" />

        {/* Glass: a soft reflection across the top of the dial */}
        <g clipPath={`url(#${id}fc)`} pointerEvents="none">
          <ellipse cx={CX - 30} cy={CY - 120} rx="170" ry="95" fill={`url(#${id}glass)`} transform={`rotate(-14 ${CX - 30} ${CY - 120})`} />
        </g>
      </svg>

      {/* Digital readout in the open bottom of the dial (always light on the dark face); re-keyed per stage. */}
      <div key={phase} className="swap-in pointer-events-none absolute inset-x-0 top-[63%] flex flex-col items-center text-white" aria-hidden="true">
        <span className="flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-[0.2em] text-slate-300 uppercase">
          <span className={cn("size-1.5 rounded-full", active && "animate-pulse")} style={{ background: s.glow }} />
          {s.label}
        </span>
        <span className="font-mono text-[2.2rem] leading-tight font-semibold tracking-tight tabular-nums [text-shadow:0_0_18px_rgba(255,255,255,0.18)] sm:text-[2.75rem]">{value}</span>
        <span className="text-xs font-medium tracking-wide text-slate-300">{unit}</span>
      </div>
    </div>
  );
});
