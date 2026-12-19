"use client";

import { Play, RotateCcw, Square } from "lucide-react";

import { LiveDot } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useEased } from "@/hooks/use-live";
import type { TestState } from "@/hooks/use-speed-test";
import { formatMs, formatRate, speedLabel, type RateUnit } from "@/lib/format";
import { METRICS } from "@/lib/theme";

interface Props {
  state: TestState;
  unit: RateUnit;
  onToggle: () => void;
}

export function SpeedReadout({ state, unit, onToggle }: Props) {
  const { phase, running, download, upload, latency, live } = state;
  const measuring = phase === "download";
  const eased = useEased(measuring ? live : download ?? 0);
  const rate = formatRate(measuring ? eased : download, unit);
  const action = running ? "Stop test" : phase === "idle" ? "Start test" : "Test again";
  const Icon = running ? Square : phase === "idle" ? Play : RotateCcw;
  const secondary = [
    { metric: METRICS.upload, text: phase === "upload" ? speedLabel(live, unit) : upload != null ? speedLabel(upload, unit) : "—" },
    { metric: METRICS.ping, text: latency != null ? formatMs(latency) + " ms" : "—" },
    { metric: METRICS.jitter, text: state.jitter != null ? formatMs(state.jitter) + " ms" : "—" },
  ];

  return (
    <div className="relative mt-6 flex flex-col items-center sm:mt-3">
      <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground sm:text-base">
        {running && <LiveDot className="text-primary" />}
        {measuring ? "Measuring download speed" : download != null ? "Your download speed" : phase === "latency" ? "Checking your connection" : "Download speed"}
      </p>
      <div className="my-3 flex items-center justify-center gap-3 sm:gap-6">
        <span className="text-[clamp(3.25rem,16vw,10rem)] leading-none font-semibold tracking-[-0.045em] tabular-nums">
          {download != null || measuring ? rate.value : "—"}
        </span>
        <div className="flex flex-col items-center gap-1.5 sm:gap-3">
          <span className="text-lg font-semibold tracking-tight text-primary sm:text-3xl">{rate.unit}</span>
          <Button size="icon" variant="liquid" aria-label={action} title={action} onClick={onToggle}
            className="size-11 sm:size-14 sm:[&_svg]:size-5">
            <Icon className={running ? "fill-current" : undefined} />
          </Button>
        </div>
      </div>
      <dl className="mt-6 grid w-full max-w-lg grid-cols-3 divide-x divide-border">
        {secondary.map(({ metric, text }) => (
          <div key={metric.label} className="text-center">
            <dt className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
              <metric.icon className={"size-4 " + metric.text} aria-hidden="true" />{metric.label}
            </dt>
            <dd className="mt-1 text-sm font-semibold tracking-tight tabular-nums sm:text-2xl">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
