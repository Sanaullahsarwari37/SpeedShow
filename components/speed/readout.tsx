"use client";

import { Play, RotateCcw, Square } from "lucide-react";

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
  ];

  return (
    <div className="relative flex flex-col items-center">
      <p className="text-sm font-medium text-muted-foreground sm:text-lg">
        {measuring ? "Measuring download speed" : download != null ? "Your download speed" : phase === "latency" ? "Checking your connection" : "Download speed"}
      </p>
      <div className="my-3 flex items-center justify-center gap-3 sm:gap-6">
        <span className="text-[clamp(3.25rem,16vw,10rem)] leading-none font-semibold tracking-[-0.065em] tabular-nums">
          {download != null || measuring ? rate.value : "—"}
        </span>
        <div className="flex flex-col items-center gap-1.5 sm:gap-3">
          <span className="text-lg font-semibold tracking-tight text-cyan-700 sm:text-3xl dark:text-cyan-300">{rate.unit}</span>
          <Button size="icon" variant={running ? "outline" : "liquid"} aria-label={action} title={action} onClick={onToggle}
            className="size-11 sm:size-14 sm:[&_svg]:size-5">
            <Icon className={running ? "fill-current" : undefined} />
          </Button>
        </div>
      </div>
      <dl className="mt-4 grid w-full max-w-md grid-cols-2 divide-x divide-border">
        {secondary.map(({ metric, text }) => (
          <div key={metric.label} className="text-center">
            <dt className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
              <metric.icon className={"size-4 " + metric.text} aria-hidden="true" />{metric.label}
            </dt>
            <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
