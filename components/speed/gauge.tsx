"use client";

import * as React from "react";

import { useEased } from "@/hooks/use-live";
import { useSvgId } from "@/hooks/use-ui";
import { formatRate, speedLabel, type RateUnit } from "@/lib/format";
import type { Phase } from "@/lib/speedtest";
import { METRICS } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Speedometer on the industry-standard scale (0 · 1 · 5 · 10 · 20 · 30 · 50 · 75 · 100 · 250 ·
 * 500 · 1000 Mbps, equal angle per step), drawn as an open 240° horseshoe of LED segments:
 *  - segments light up to the live speed, shading through the stage's colours
 *  - a slim needle points at the exact value; a peak-hold marker keeps the stage's best
 *  - the digital readout sits in the opening at the bottom
 * Above 1 Gbps the scale switches to a multi-gig range (up to 10 Gbps). Uses the theme's
 * foreground colour, so it reads the same on light and dark cards.
 */

const CX = 200;
const CY = 212;
const R = 152; // segment ring centre line
const START = 150; // degrees, 0 = east, clockwise: lower left …
const SWEEP = 240; // … over the top to lower right
const SEGMENTS = 55; // 11 scale steps × 5
const NEEDLE = 112;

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
const scaleLabel = (v: number) => (v >= 1000 ? `${v / 1000}G` : String(v));

/** One LED segment: a short, thick arc piece with a small gap to its neighbours. */
const SEGMENT_PATHS = Array.from({ length: SEGMENTS }, (_, i) => {
  const per = SWEEP / SEGMENTS;
  const a0 = START + i * per + per * 0.14;
  const a1 = START + (i + 1) * per - per * 0.14;
  const [ri, ro] = [R - 11, R + 11];
  const p = [polar(ro, a0), polar(ro, a1), polar(ri, a1), polar(ri, a0)];
  return {
    f: (i + 1) / SEGMENTS,
    mid: (i + 0.5) / SEGMENTS,
    d: `M ${p[0].x} ${p[0].y} A ${ro} ${ro} 0 0 1 ${p[1].x} ${p[1].y} L ${p[2].x} ${p[2].y} A ${ri} ${ri} 0 0 0 ${p[3].x} ${p[3].y} Z`,
  };
});

/** Scale labels outside the ring and fine ticks inside it. */
function scaleMarks(scale: number[]) {
  const steps = scale.length - 1;
  return scale.map((v, i) => {
    const deg = START + (SWEEP * i) / steps;
    return { value: v, label: scaleLabel(v), f: i / steps, l: polar(R + 30, deg), a: polar(R - 18, deg), b: polar(R - 27, deg) };
  });
}
const MARKS = { std: scaleMarks(STD), gig: scaleMarks(GIG) };
const FINE = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
  const deg = START + (SWEEP * i) / SEGMENTS;
  return { a: polar(R - 18, deg), b: polar(R - 22, deg), major: i % 5 === 0 };
}).filter((t) => !t.major);

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const [p, q] = [hex(a), hex(b)];
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(",")})`;
};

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
  /** Show the readout in Mbps ("bits") or MB/s ("bytes"); the dial uses Mbps or MB/s. */
  unit?: RateUnit;
  phase: Phase;
  className?: string;
}

export const SpeedGauge = React.memo(function SpeedGauge({ mbps, phase, unit: rateUnit = "bits", className }: Props) {
  const eased = useEased(mbps);
  const s = STYLE[phase];
  const id = useSvgId("g");

  // Multi-gig range once a test passes 1 Gbps; back to the standard dial for the next test.
  const [gig, setGig] = React.useState(false);
  if (!gig && eased > 1000) setGig(true);
  const scale = gig ? GIG : STD;

  const measuring = phase === "download" || phase === "upload";
  const speed = phase === "latency" || phase === "idle" || phase === "error" ? 0 : eased;
  const fraction = toFraction(speed, scale);

  // Peak hold for the current stage (download, then upload).
  const [peak, setPeak] = React.useState({ phase, value: 0 });
  if (peak.phase !== phase && phase !== "done") setPeak({ phase, value: 0 });
  else if (measuring && speed > peak.value) setPeak({ phase, value: speed });
  const peakF = peak.value > 0 && measuring ? toFraction(peak.value, scale) : 0;

  const { value, unit } = formatRate(speed, rateUnit);
  const active = phase === "latency" || measuring;
  const angle = START + SWEEP * fraction;
  const pk = polar(R + 15, START + SWEEP * peakF);

  return (
    <div className={cn("relative mx-auto aspect-square w-full max-w-96", className)}>
      <div aria-hidden="true" className="absolute inset-[8%] rounded-full opacity-40 blur-2xl" style={{ background: `radial-gradient(circle, ${s.glow}30 0%, transparent 70%)` }} />

      <svg viewBox="0 0 400 400" className="relative size-full overflow-visible" aria-hidden="true">
        <defs>
          <filter id={`${id}glow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <linearGradient id={`${id}n`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.2" />
            <stop offset="100%" stopColor={s.glow} />
          </linearGradient>
        </defs>

        {/* Soft glow under the lit segments (static blur, redrawn only as segments light) */}
        <g filter={`url(#${id}glow)`} opacity="0.55">
          {SEGMENT_PATHS.map((seg, i) => (seg.f <= fraction + 1e-6 ? <path key={i} d={seg.d} fill={mix(s.from, s.to, seg.mid)} /> : null))}
        </g>

        {/* LED segments */}
        {SEGMENT_PATHS.map((seg, i) => {
          const full = seg.f <= fraction + 1e-6;
          const partial = !full && seg.f - 1 / SEGMENTS < fraction;
          return (
            <path
              key={i}
              d={seg.d}
              fill={full || partial ? mix(s.from, s.to, seg.mid) : "currentColor"}
              fillOpacity={full ? 1 : partial ? 0.35 + ((fraction - (seg.f - 1 / SEGMENTS)) * SEGMENTS) * 0.65 : 0.08}
            />
          );
        })}

        {/* Scale: labels outside, ticks inside */}
        {MARKS[gig ? "gig" : "std"].map((m) => {
          const lit = fraction > 0 && fraction + 1e-6 >= m.f;
          return (
            <g key={m.label}>
              <line x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} stroke={lit ? s.glow : "currentColor"} strokeOpacity={lit ? 1 : 0.45} strokeWidth="2" strokeLinecap="round" />
              <text x={m.l.x} y={m.l.y} textAnchor="middle" dominantBaseline="central" fill="currentColor" fillOpacity={lit ? 0.95 : 0.5} fontSize="12" fontWeight={lit ? 700 : 500} className="font-mono tabular-nums">
                {rateUnit === "bytes" ? m.value / 8 : m.label}
              </text>
            </g>
          );
        })}
        {FINE.map((t, i) => (
          <line key={i} x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" />
        ))}

        {/* Peak hold */}
        {peakF > 0 ? (
          <g style={{ transform: `rotate(${START + SWEEP * peakF + 90}deg)`, transformOrigin: `${pk.x}px ${pk.y}px`, transformBox: "view-box" }}>
            <path d={`M ${pk.x} ${pk.y + 4} L ${pk.x - 4.5} ${pk.y - 4} L ${pk.x + 4.5} ${pk.y - 4} Z`} fill="currentColor" fillOpacity="0.85" />
          </g>
        ) : null}

        {/* Needle */}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px`, transformBox: "view-box" }}>
          <path d={`M ${CX + 14} ${CY - 3} L ${CX + NEEDLE} ${CY - 0.8} L ${CX + NEEDLE} ${CY + 0.8} L ${CX + 14} ${CY + 3} Z`} fill={`url(#${id}n)`} />
        </g>
        <circle cx={CX} cy={CY} r="11" fill="none" stroke={s.glow} strokeWidth="2.5" strokeOpacity={active ? 1 : 0.6} />
        <circle cx={CX} cy={CY} r="4" fill="currentColor" />

        {/* Stage label above the hub */}
        <text x={CX} y={CY - 44} textAnchor="middle" fill="currentColor" fillOpacity="0.55" fontSize="11" fontWeight="600" letterSpacing="2.5">
          {s.label.toUpperCase()}
        </text>
      </svg>

      {/* Digital readout in the opening at the bottom; re-keyed per stage so it glides in on each switch. */}
      <div key={phase} className="swap-in pointer-events-none absolute inset-x-0 top-[64%] flex flex-col items-center text-foreground" aria-hidden="true">
        <span className="font-mono text-[2.6rem] leading-none font-semibold tracking-tight tabular-nums sm:text-[3.1rem]">{value}</span>
        <span className="mt-1.5 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground">
          <span className={cn("size-1.5 rounded-full", active && "animate-pulse")} style={{ background: s.glow }} />
          {unit}
          {peakF > 0 ? <span className="tabular-nums">· peak {speedLabel(peak.value, rateUnit)}</span> : null}
        </span>
      </div>
    </div>
  );
});
