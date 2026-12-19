"use client";

import * as React from "react";

import { LiveDot } from "@/components/ui/primitives";
import type { Direction, SeriesPoint } from "@/hooks/use-live";
import { useSvgId } from "@/hooks/use-ui";
import { formatRate, type RateUnit } from "@/lib/format";
import { areaPath, niceMax, smoothPath, type Point } from "@/lib/svg";
import { METRICS } from "@/lib/theme";

const W = 640;
const H = 160;
const BOX = { top: 16, bottom: 10 };
const GRID = [0, 0.25, 0.5, 0.75];
const DIRS: Direction[] = ["download", "upload"];

/** Real-time throughput chart; colours come from the shared metric config. */
export const LiveChart = React.memo(function LiveChart({ series, live, unit }: { unit: RateUnit; series: SeriesPoint[]; live: boolean }) {
  const id = useSvgId("c");
  const max = niceMax(Math.max(0.5, ...series.map((p) => p.mbps)) * 1.2);
  // Use measured time so a delayed browser tick leaves the correct horizontal gap.
  const first = series[0]?.elapsedMs ?? 0;
  const duration = (series.at(-1)?.elapsedMs ?? first) - first;
  const span = Math.max(live ? 10000 : 1, duration);
  const pts: Point[] = series.map((p) => [
    W * (p.elapsedMs - first) / span,
    H - BOX.bottom - p.mbps / max * (H - BOX.top - BOX.bottom),
  ]);
  const lineFor = (dir: Direction): Point[] => pts.filter((_, i) => series[i].phase === dir);
  const tip = pts[pts.length - 1];
  const tipColor = METRICS[series[series.length - 1]?.phase ?? "download"].ink.from;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <LiveDot on={live} className={live ? METRICS[series.at(-1)?.phase ?? "download"].text : "text-muted-foreground"} />
        {live ? "Live throughput" : "Throughput"}
        <span className="ml-auto tabular-nums">{(duration / 1000).toFixed(1)} s</span>
      </div>
      <div className="relative overflow-hidden rounded-[var(--radius-tile)] border border-border bg-gradient-to-b from-foreground/[0.04] to-transparent">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-28 w-full sm:h-32" role="img" aria-label="Real-time download and upload throughput">
          <defs>
            {DIRS.map((d) => (
              <React.Fragment key={d}>
                <linearGradient id={`${id}f${d}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: METRICS[d].ink.from }} stopOpacity="0.32" />
                  <stop offset="100%" style={{ stopColor: METRICS[d].ink.from }} stopOpacity="0" />
                </linearGradient>
                <linearGradient id={`${id}s${d}`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" style={{ stopColor: METRICS[d].ink.from }} />
                  <stop offset="100%" style={{ stopColor: METRICS[d].ink.to }} />
                </linearGradient>
              </React.Fragment>
            ))}
          </defs>
          {GRID.map((g) => {
            const y = BOX.top + (H - BOX.top - BOX.bottom) * g;
            return <line key={g} x1="0" x2={W} y1={y} y2={y} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="4 8" vectorEffect="non-scaling-stroke" />;
          })}
          {DIRS.map((d) => {
            const p = lineFor(d);
            if (p.length < 2) return null;
            return (
              <g key={d}>
                <path d={areaPath(p, H - BOX.bottom)} fill={`url(#${id}f${d})`} />
                <path d={smoothPath(p)} fill="none" stroke={`url(#${id}s${d})`} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {live && tip ? (
          <span
            aria-hidden="true"
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-[var(--surface)] shadow-[0_0_12px_currentColor]"
            style={{ left: `${(tip[0] / W) * 100}%`, top: `${(tip[1] / H) * 100}%`, borderColor: tipColor, color: tipColor }}
          />
        ) : null}
        {/* Value of each gridline (top = scale maximum) */}
        {series.length
          ? GRID.map((g) => {
              const v = formatRate(max * (1 - g), unit);
              return (
                <span
                  key={g}
                  className="pointer-events-none absolute right-2 -translate-y-1/2 rounded bg-[var(--surface)]/70 px-1 text-[0.65rem] leading-tight text-muted-foreground tabular-nums"
                  style={{ top: `${((BOX.top + (H - BOX.top - BOX.bottom) * g) / H) * 100}%` }}
                >
                  {g === 0 ? <span className="sr-only">Scale maximum: </span> : null}
                  {v.value} {v.unit}
                </span>
              );
            })
          : null}
        {!series.length ? <span className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">Waiting for samples</span> : null}
      </div>
    </div>
  );
});
