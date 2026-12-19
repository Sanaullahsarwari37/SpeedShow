"use client";

import * as React from "react";

import { Timer } from "lucide-react";

import { Chip, LiveDot } from "@/components/ui/primitives";
import { SegmentedControl, type SegmentOption } from "@/components/ui/segmented";
import { Surface, SurfaceHeader } from "@/components/ui/surface";
import type { TestState } from "@/hooks/use-speed-test";
import { formatMs, type RateUnit } from "@/lib/format";
import { bufferbloatGrade } from "@/lib/rating";
import { METRICS, type MetricKey } from "@/lib/theme";
import { cn, cssVars } from "@/lib/utils";

const LABEL = "flex items-center gap-1.5 text-xs font-medium text-muted-foreground";

const RATE_OPTIONS: SegmentOption<RateUnit>[] = [
  { value: "bits", label: "Mbps" },
  { value: "bytes", label: "MB/s" },
];

/** Mbps ⇄ MB/s switch for the speed figures (remembered in this browser). */
export function UnitSwitch({ unit, onChange }: { unit: RateUnit; onChange: (u: RateUnit) => void }) {
  return <SegmentedControl label="Speed unit" options={RATE_OPTIONS} value={unit} onChange={onChange} className="me-1" />;
}

function Small({ metric, value, note, active }: { metric: MetricKey; value: string; note?: string; active?: boolean }) {
  const m = METRICS[metric];
  return (
    <div className="min-w-0 px-3 py-4 sm:px-6">
      <dt className={LABEL}>
        <m.icon className={cn("size-3.5", m.text)} aria-hidden="true" />
        {"short" in m ? m.short : m.label}
        {active ? <LiveDot className={cn("ms-0.5", m.text)} /> : null}
      </dt>
      <dd className="mt-1.5 flex items-baseline gap-1">
        <span className="font-mono text-xl sm:text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
        <span className="text-xs text-muted-foreground">ms</span>
      </dd>
      <dd className="mt-0.5 h-4 truncate text-[0.7rem] text-muted-foreground">{note}</dd>
    </div>
  );
}

/** Ping, loaded ping and jitter, with a bufferbloat grade once loaded latency is known. */
export const LatencyTile = React.memo(function LatencyTile({ state }: { state: TestState }) {
  const loaded = [state.loadedDown, state.loadedUp].filter((v): v is number => v != null);
  const worst = loaded.length === 2 ? Math.max(...loaded) : null;
  const grade = state.phase === "done" ? bufferbloatGrade(state.latency, worst) : null;
  return (
    <Surface as="div">
      <SurfaceHeader
        icon={Timer}
        title="Responsiveness"
        actions={
          grade ? (
            <Chip tone={grade.tone} className="me-2 font-mono max-sm:text-[0.65rem]">
              Bufferbloat {grade.grade}
            </Chip>
          ) : (
            <span className="pe-2 text-xs text-muted-foreground">{state.phase === "done" ? "Grade unavailable" : "Grade pending"}</span>
          )
        }
      />
      <dl className="grid grid-cols-3 divide-x divide-border">
        <Small metric="ping" note="Idle" value={formatMs(state.latency)} active={state.phase === "latency"} />
        {state.liveLoaded != null ? (
          // Live: ping taken right now while the line is saturated.
          <Small metric="loaded" value={formatMs(state.liveLoaded)} note={`${state.phase === "upload" ? "↑ Upload" : "↓ Download"}`} active />
        ) : (
          <Small metric="loaded" value={formatMs(worst)} note={loaded.length ? `↓ ${formatMs(state.loadedDown)} · ↑ ${formatMs(state.loadedUp)}` : undefined} />
        )}
        <Small metric="jitter" note="Variation" value={formatMs(state.jitter)} />
      </dl>
    </Surface>
  );
});
