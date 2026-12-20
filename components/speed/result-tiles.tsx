"use client";

import * as React from "react";

import { Hint } from "@/components/ui/tooltip";
import { Timer } from "lucide-react";

import { Chip } from "@/components/ui/primitives";
import { SegmentedControl, type SegmentOption } from "@/components/ui/segmented";
import { Surface, SurfaceHeader } from "@/components/ui/surface";
import type { TestState } from "@/hooks/use-speed-test";
import { formatMs, speedLabel, type RateUnit } from "@/lib/format";
import { bufferbloatGrade } from "@/lib/rating";
import { METRICS, type MetricKey } from "@/lib/theme";
import { cn } from "@/lib/utils";

const LABEL = "flex items-center gap-1.5 text-xs font-medium text-muted-foreground";

const RATE_OPTIONS: SegmentOption<RateUnit>[] = [
  { value: "bits", label: "Mbps" },
  { value: "bytes", label: "MB/s" },
];

/** Mbps ⇄ MB/s switch for the speed figures (remembered in this browser). */
export function UnitSwitch({ unit, onChange }: { unit: RateUnit; onChange: (u: RateUnit) => void }) {
  return <SegmentedControl label="Speed unit" options={RATE_OPTIONS} value={unit} onChange={onChange} className="me-1" />;
}

function Small({ metric, value, note }: { metric: MetricKey; value: string; note?: string }) {
  const m = METRICS[metric];
  return (
    <div className="min-w-0 px-3 py-4 sm:px-6">
      <dt className={LABEL}>
        <m.icon className={cn("size-3.5", m.text)} aria-hidden="true" />
        {"short" in m ? m.short : m.label}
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
        <Small metric="ping" note="Idle" value={formatMs(state.latency)} />
        {state.liveLoaded != null ? (
          // Live: ping taken right now while the line is saturated.
          <Small metric="loaded" value={formatMs(state.liveLoaded)} note={`${state.phase === "upload" ? "↑ Upload" : "↓ Download"}`} />
        ) : (
          <Small metric="loaded" value={formatMs(worst)} note={loaded.length ? `↓ ${formatMs(state.loadedDown)} · ↑ ${formatMs(state.loadedUp)}` : undefined} />
        )}
        <Small metric="jitter" note="Variation" value={formatMs(state.jitter)} />
      </dl>
    </Surface>
  );
});

const HELP = {
  download: "How fast you receive data. The result averages the transfer after the first second.",
  upload: "How fast you send data. Only uploads confirmed by the test server count.",
  ping: "Median round-trip delay to the test server while the connection is idle.",
  jitter: "Average change between consecutive ping readings. Lower values mean more consistent timing.",
};

export function SpeedSummary({ state, unit }: { state: TestState; unit: RateUnit }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:gap-3">
      {(["download", "upload", "ping", "jitter"] as const).map((key) => {
        const metric = METRICS[key];
        const active = state.phase === (key === "ping" ? "latency" : key);
        const speed = key === "download" || key === "upload";
        const unavailable = state.phase === "partial" && key === "upload";
        const value = active && key === "download" ? state.live : state[key === "ping" ? "latency" : key];
        return (
          <div key={key} className="glass rounded-[var(--radius-panel)] px-2 py-2.5 sm:px-4 sm:py-4">
            <dt className={cn(LABEL, "gap-1 max-[380px]:gap-0.5")}>
              <metric.icon className={cn("size-4 shrink-0 sm:size-5", metric.text)} aria-hidden="true" />
              {metric.label}
              <Hint label={metric.label} text={unavailable ? "The server did not confirm an upload speed. Select Test again to retry." : HELP[key]} />
            </dt>
            <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums sm:text-2xl lg:text-3xl">
              {unavailable ? <span className="text-sm font-medium text-muted-foreground">Unavailable</span> : value == null ? "—" : speed ? speedLabel(value, unit) : formatMs(value) + " ms"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
