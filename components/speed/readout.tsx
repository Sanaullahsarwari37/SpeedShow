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
  onToggle: () => void;
}

function Dial({ value, unit, uploading, label }: { value: number | null; unit: RateUnit; uploading: boolean; label: string }) {
  const id = useSvgId("dial");
  const eased = useEased(value ?? 0);
  const fraction = dialFraction(eased, unit);
  const tip = point(fraction, 161);
  const angle = START + fraction * SWEEP;
  const rate = formatRate(value, unit);
  const ink = uploading ? METRICS.upload.ink : METRICS.download.ink;
  return (
    <svg viewBox="0 0 440 405" className="w-full tabular-nums" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor={uploading ? ink.to : "var(--primary)"} />
          <stop offset="1" stopColor={uploading ? ink.from : ink.to} />
        </linearGradient>
      </defs>
      <circle cx="220" cy="214" r="116" fill="var(--muted)" />
      <Scale unit={unit} />
      <g strokeWidth="13" strokeLinecap="round" fill="none">
        <path d={arc} stroke="var(--border)" />
        {fraction > 0 && <path d={arc} stroke={`url(#${id})`} pathLength="1" strokeDasharray={`${fraction} 1`} />}
      </g>
      {value != null && (
        <g>
          <circle cx={tip.x} cy={tip.y} r="9" stroke="var(--surface)" strokeWidth="3" fill={ink.from} />
          <g transform={`rotate(${angle} 220 214)`}>
            <path d="M207 214 L220 208 L346 214 L220 220 Z" fill={ink.from} />
            <circle cx="220" cy="214" r="10" fill="var(--surface)" stroke={ink.from} strokeWidth="3" />
            <circle cx="220" cy="214" r="4" fill={ink.from} />
          </g>
        </g>
      )}
      <g textAnchor="middle" fill="currentColor">
        <text x="220" y="253" fontSize="15" fontWeight="500" className="text-muted-foreground">{label}</text>
        <text x="220" y="291" fontSize="40" fontWeight="600" letterSpacing="-1">{value == null ? "—" : rate.value}<tspan dx="6" fontSize="16" letterSpacing="0" fill={ink.from}>{rate.unit}</tspan></text>
        {rate.unit !== (unit === "bits" ? "Mbps" : "MB/s") && <text x="220" y="397" fontSize="14" className="text-muted-foreground">Scale in {unit === "bits" ? "Mbps" : "MB/s"}</text>}
      </g>
    </svg>
  );
}

export function SpeedReadout({ state, unit, onToggle }: Props) {
  const { phase, running, download, live } = state;
  const uploading = phase === "upload";
  const value = uploading || phase === "download" ? live : download;
  const label = {
    idle: "Ready",
    latency: "Checking ping",
    download: "Download",
    upload: "Upload",
    done: "Download",
    error: download ? "Download" : "Test interrupted",
  }[phase];
  const action = running ? "Stop test" : phase === "idle" ? "Start test" : "Test again";
  const Icon = running ? Square : phase === "idle" ? Play : RotateCcw;
  return (
    <div className="relative mx-auto w-full max-w-[28rem]">
      <Dial key={phase} value={value} unit={unit} uploading={uploading} label={label} />
      <Button variant={running ? "outline" : "liquid"} onClick={onToggle} className="absolute bottom-[9%] left-1/2 h-9 -translate-x-1/2 px-4 text-xs min-[420px]:h-11 min-[420px]:px-6 min-[420px]:text-sm">
        <Icon className={running ? "fill-current" : undefined} /> {action}
      </Button>
    </div>
  );
}
