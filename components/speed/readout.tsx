import { memo } from "react";
import { Play, RotateCcw, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSvgId } from "@/hooks/use-ui";
import { useEased } from "@/hooks/use-live";
import type { TestState } from "@/hooks/use-speed-test";
import { formatRate, type RateUnit } from "@/lib/format";
import { dialFraction, scales } from "@/lib/dial";
import { METRICS } from "@/lib/theme";

const START = 145;
const SWEEP = 250;
const point = (fraction: number, radius: number) => {
  const radians = (START + fraction * SWEEP) * Math.PI / 180;
  return { x: 220 + radius * Math.cos(radians), y: 214 + radius * Math.sin(radians) };
};
const start = point(0, 161);
const end = point(1, 161);
const arc = `M${start.x} ${start.y} A161 161 0 1 1 ${end.x} ${end.y}`;

const Scale = memo(function Scale({ unit }: { unit: RateUnit }) {
  const marks = scales[unit];
  const steps = (marks.length - 1) * 6;
  return (
    <g fill="currentColor" className="text-muted-foreground">
      {Array.from({ length: steps + 1 }, (_, i) => {
        const major = i % 6 === 0;
        const a = point(i / steps, 146);
        const b = point(i / steps, major ? 133 : 141);
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeOpacity={major ? 0.8 : 0.36} strokeWidth={major ? 2 : 1.5} />;
      })}
      {marks.map((v, i) => (
        <text key={v} {...point(i / (marks.length - 1), 189)} fontSize="16" fontWeight="500" textAnchor="middle" dominantBaseline="central">
          {v >= 1000 ? v / 1000 + "k" : v}
        </text>
      ))}
    </g>
  );
});

interface Props {
  state: TestState;
  unit: RateUnit;
  onIntent: () => void;
  onToggle: () => void;
}

interface DialProps {
  value: number | null;
  unit: RateUnit;
  uploading: boolean;
  label: string;
  live: boolean;
}

function Reading({ value, unit, uploading, label, live }: DialProps) {
  const eased = useEased(value ?? 0, live && value != null);
  const rate = formatRate(eased, unit);
  const ink = uploading ? METRICS.upload.ink : METRICS.download.ink;
  return (
    <g textAnchor="middle" fill="currentColor">
      <text x="220" y="146" fontSize="19" fontWeight="500" className="text-muted-foreground">{label}</text>
      <text x="220" y="230" fontSize={rate.value.length > 5 ? 62 : 78} fontWeight="600" letterSpacing="-3">{value == null ? "—" : rate.value}</text>
      <text x="220" y="269" fontSize="23" fontWeight="600" fill={ink.from}>{rate.unit}</text>
      {rate.unit !== (unit === "bits" ? "Mbps" : "MB/s") && <text x="220" y="318" fontSize="16" className="text-muted-foreground">Scale in {unit === "bits" ? "Mbps" : "MB/s"}</text>}
    </g>
  );
}

function Dial({ value, unit, uploading, label, live }: DialProps) {
  const id = useSvgId("dial");
  const fraction = dialFraction(value ?? 0, unit);
  const ink = uploading ? METRICS.upload.ink : METRICS.download.ink;
  return (
    <svg viewBox="0 0 440 340" className="block h-auto w-full tabular-nums" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor={uploading ? ink.to : "var(--primary)"} />
          <stop offset="1" stopColor={uploading ? ink.from : ink.to} />
        </linearGradient>
      </defs>
      <Scale unit={unit} />
      <g strokeWidth="13" strokeLinecap="round" fill="none">
        <path d={arc} stroke="var(--border)" />
        <path
          d={arc} stroke={`url(#${id})`} pathLength="1" strokeDasharray="1 1"
          strokeDashoffset={1 - fraction} opacity={fraction > 0 ? 1 : 0}
          className={live ? "dial-progress" : undefined}
        />
      </g>
      <Reading value={value} unit={unit} uploading={uploading} label={label} live={live} />
    </svg>
  );
}

export function SpeedReadout({ state, unit, onIntent, onToggle }: Props) {
  const { phase, running, download } = state;
  const uploading = phase === "upload";
  const value = uploading ? state.upload : download;
  const label = {
    idle: "Ready",
    latency: "Checking ping",
    download: download == null ? "Warming up" : "Download",
    upload: "Upload",
    done: "Download",
    partial: "Download",
    error: download ? "Download" : "Test interrupted",
  }[phase];
  const action = running ? "Stop test" : phase === "idle" ? "Start test" : "Test again";
  const Icon = running ? Square : phase === "idle" ? Play : RotateCcw;
  return (
    <div className="mx-auto flex w-full max-w-[clamp(16rem,40svh,23rem)] flex-col items-center gap-2 pb-1 sm:gap-4 sm:pb-2">
      <Dial key={phase} live={running} value={value} unit={unit} uploading={uploading} label={label} />
      <Button variant={running ? "outline" : "liquid"}
        onPointerDown={onIntent}
        onKeyDown={(event) => { if (event.key === " " || event.key === "Enter") onIntent(); }}
        onClick={onToggle} className="h-11 min-w-36 rounded-full px-6 text-sm">
        <Icon className={running ? "fill-current" : undefined} /> {action}
      </Button>
    </div>
  );
}
