"use client";

import * as React from "react";

import { Activity } from "lucide-react";

import { LiveDot } from "@/components/ui/primitives";
import { SurfaceHeader } from "@/components/ui/surface";
import type { Direction, SeriesPoint } from "@/hooks/use-live";
import { useSvgId } from "@/hooks/use-ui";
import { formatSpeed } from "@/lib/format";
import { areaPath, niceMax, smoothPath, toPoints, type Point } from "@/lib/svg";
import { METRICS } from "@/lib/theme";

const W = 640;
const H = 160;
const BOX = { width: W, height: H, top: 16, bottom: 10 };
const DIRS: Direction[] = ["download", "upload"];

/** Real-time throughput chart; colours come from the shared metric config. */
export const LiveChart = React.memo(function LiveChart({ series, live }: { series: SeriesPoint[]; live: boolean }) {
  const id = useSvgId("c");
  const max = niceMax(Math.max(0.5, ...series.map((p) => p.mbps)) * 1.2);
  // While running, leave room ahead of the tip; when finished, use the full width.
  const pts = toPoints(
    series.map((p) => p.mbps),
    { ...BOX, max, slots: live ? Math.max(120, series.length) : series.length },
  );
  const firstUp = series.findIndex((p) => p.phase === "upload");
  const lineFor = (dir: Direction): Point[] => {
    const own = pts.filter((_, i) => series[i].phase === dir);
    // Join upload to the end of download so the trace is continuous.
    return dir === "upload" && firstUp > 0 ? [pts[firstUp - 1], ...own] : own;
  };
  const tip = pts[pts.length - 1];
  const tipColor = METRICS[series[series.length - 1]?.phase ?? "download"].ink.from;

  return (
    <div className="flex h-full flex-col">
      <SurfaceHeader
        icon={Activity}
        title={
          <span className="flex items-center gap-2">
            Live throughput <LiveDot on={live} className={live ? METRICS.download.text : "text-muted-foreground"} />
          </span>
        }
        actions={
          <span className="flex items-center gap-3 pe-2 text-xs text-muted-foreground">
            {DIRS.map((d) => (
              <span key={d} className="flex items-center gap-1.5">
                <i aria-hidden="true" className={`size-2 rounded-full ${METRICS[d].dot}`} /> {METRICS[d].label}
              </span>
            ))}
          </span>
        }
      />
      <div className="flex flex-1 flex-col justify-center p-4 sm:px-5">
      <div className="relative overflow-hidden rounded-[var(--radius-tile)] border border-border bg-gradient-to-b from-foreground/[0.04] to-transparent">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-36 w-full sm:h-40" role="img" aria-label="Real-time download and upload throughput">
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
          {[0, 0.25, 0.5, 0.75].map((g) => {
            const y = BOX.top + (H - BOX.top - BOX.bottom) * g;
            return <line key={g} x1="0" x2={W} y1={y} y2={y} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="4 8" vectorEffect="non-scaling-stroke" />;
          })}
          {DIRS.map((d) => {
            const p = lineFor(d);
            if (p.length < 2) return null;
            return (
              <g key={d}>
                <path d={areaPath(p, H)} fill={`url(#${id}f${d})`} />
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
          ? [0, 0.25, 0.5, 0.75].map((g) => {
              const v = formatSpeed(max * (1 - g));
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
        {!series.length ? <span className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">The speed curve appears here during the test</span> : null}
      </div>
      </div>
    </div>
  );
});
