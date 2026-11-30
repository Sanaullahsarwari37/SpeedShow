import { Sun as SunIcon } from "lucide-react";

import { Surface, SurfaceHeader } from "@/components/ui/surface";
import { MoonGlyph } from "@/components/weather/sky";
import { SunHorizonIcon } from "@/components/weather/weather-icon";
import type { SunState } from "@/components/weather/use-sun";
import { useSvgId } from "@/hooks/use-ui";
import { formatClock, formatMinutes } from "@/lib/format";

/* ------------------------------------------------------------------ */
/* 24-hour sun path                                                    */
/* ------------------------------------------------------------------ */

const W = 360;
const H = 150;
const HY = 96; // horizon
const AMP = 70; // peak height above the horizon
const BELOW = 30; // deepest dip below the horizon (midnight)
const DAY = 1440;

/**
 * Sun height through the day as a cosine centred on solar noon, scaled so it
 * crosses the horizon exactly at sunrise and sunset (1 = noon peak, < 0 = below).
 */
function elevation(t: number, noon: number, daylight: number) {
  const c0 = Math.cos((Math.PI * daylight) / DAY);
  return (Math.cos((2 * Math.PI * (t - noon)) / DAY) - c0) / (1 - c0);
}

/**
 * Sky colour across the day, as [minute, colour, opacity] stops: night, civil dawn,
 * a warm sunrise, full day, a warm sunset, dusk, night. Placed at today's real times.
 */
function skyBand(s: SunState): [number, string, number][] {
  const rise = s.rise!;
  const set = s.set!;
  const dawn = s.civil?.up ?? rise - 30;
  const dusk = s.civil?.down ?? set + 30;
  const gUp = s.golden?.up ?? rise + 50;
  const gDown = s.golden?.down ?? set - 50;
  return [
    [0, "#1e2b5e", 0.55],
    [dawn, "#3b3f86", 0.5],
    [rise, "#f59e5b", 0.55],
    [gUp, "#8ec9f2", 0.45],
    [gDown, "#8ec9f2", 0.45],
    [set, "#f2845a", 0.55],
    [dusk, "#4b3c88", 0.5],
    [DAY, "#1e2b5e", 0.55],
  ];
}

function SunPath({ s }: { s: SunState }) {
  const id = useSvgId("sp");
  if (s.rise == null || s.set == null || s.daylight == null) return null;
  const noon = (s.rise + s.set) / 2;
  // Above the horizon scale to AMP; below it, scale the night dip so its lowest point is BELOW deep.
  const floor = Math.abs(elevation(noon + DAY / 2, noon, s.daylight)) || 1;
  const y = (t: number) => {
    const e = elevation(t, noon, s.daylight!);
    return e >= 0 ? HY - e * AMP : HY - (e / floor) * BELOW;
  };
  const x = (t: number) => (t / DAY) * W;
  const pts: [number, number][] = [];
  for (let t = 0; t <= DAY; t += 10) pts.push([x(t), y(t)]);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
  const now = s.minutes;
  const sx = x(now);
  const sy = y(now);
  const up = sy < HY;
  const band = skyBand(s).sort((a, b) => a[0] - b[0]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Sun path today. Sunrise ${formatClock(s.rise)}, sunset ${formatClock(s.set)}. ${s.next}.`}>
      <defs>
        {/* The day's sky, left to right */}
        <linearGradient id={`${id}b`} x1="0" y1="0" x2={W} y2="0" gradientUnits="userSpaceOnUse">
          {band.map(([t, c, o], i) => (
            <stop key={i} offset={Math.min(1, Math.max(0, t / DAY))} stopColor={c} stopOpacity={o} />
          ))}
        </linearGradient>
        {/* Brightest at the horizon, fading upward, like real twilight */}
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.15" />
          <stop offset="1" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id={`${id}m`}>
          <rect x="0" y="0" width={W} height={HY} fill={`url(#${id}f)`} />
        </mask>
        <clipPath id={`${id}p`}>
          <rect x="0" y="0" width={sx} height={H} />
        </clipPath>
        <radialGradient id={`${id}h`}>
          <stop offset="0" stopColor="#fff2c2" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#ffc94a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffb020" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Sky above the horizon, ground below */}
      <rect x="0" y="0" width={W} height={HY} rx="10" fill={`url(#${id}b)`} mask={`url(#${id}m)`} />
      <rect x="0" y={HY} width={W} height={H - HY - 16} fill="currentColor" fillOpacity="0.05" />

      {/* Whole day (future) dashed, the elapsed part solid */}
      <path d={line} fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.5" strokeDasharray="3 4" />
      <path d={line} fill="none" stroke="#f5a524" strokeWidth="2.25" strokeLinecap="round" clipPath={`url(#${id}p)`} />

      {/* Horizon + sunrise / sunset ticks */}
      <line x1="0" x2={W} y1={HY} y2={HY} stroke="currentColor" strokeOpacity="0.3" />
      {[s.rise, s.set].map((t, i) => (
        <g key={t}>
          <circle cx={x(t)} cy={HY} r="2.5" style={{ fill: "var(--surface)" }} stroke="currentColor" strokeOpacity="0.6" />
          {/* Outside the arc: sunrise label to its left, sunset to its right */}
          <text x={x(t) + (i ? 7 : -7)} y={HY - 7} textAnchor={i ? "start" : "end"} fontSize="10" fontWeight="500" fill="currentColor" fillOpacity="0.85">
            {formatClock(t)}
          </text>
        </g>
      ))}
      {/* Time axis */}
      {[0, 360, 720, 1080, 1440].map((t) => (
        <text key={t} x={Math.min(W - 2, Math.max(2, x(t)))} y={H - 2} textAnchor={t === 0 ? "start" : t === 1440 ? "end" : "middle"} fontSize="9" fill="currentColor" fillOpacity="0.6">
          {formatClock(t % DAY, { minute: undefined })}
        </text>
      ))}

      {/* Now: the sun itself (shared icon gradients), dimmed below the horizon */}
      <line x1={sx} x2={sx} y1="8" y2={HY} stroke="currentColor" strokeOpacity="0.12" />
      {up ? (
        <g>
          <circle cx={sx} cy={sy} r="20" fill={`url(#${id}h)`} />
          <circle cx={sx} cy={sy} r="6.5" fill="url(#wi-sun)" />
        </g>
      ) : (
        <circle cx={sx} cy={sy} r="4.5" fill="#f5a524" fillOpacity="0.35" stroke="#f5a524" strokeOpacity="0.7" strokeWidth="1.2" />
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 bg-[var(--surface)] px-4 py-3.5 sm:px-5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums">{value}</dd>
      {note ? <dd className="truncate text-xs text-muted-foreground" title={note}>{note}</dd> : null}
    </div>
  );
}

const hrs = (h: number) => `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)} h`;

export function SunMoon({ s }: { s: SunState }) {
  const change = s.daylightChange;
  const sunshine = s.today?.sunshineH ?? null;

  return (
    <Surface as="div" className="h-full">
      <SurfaceHeader icon={SunIcon} title="Sun & moon" actions={<span className="pe-2 text-xs text-muted-foreground tabular-nums">{s.next}</span>} />

      {s.polar ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground sm:px-6">{s.isUp ? "Polar day: the sun stays up all day." : "Polar night: the sun stays down all day."}</p>
      ) : (
        <div className="px-4 pt-4 pb-2 sm:px-5">
          <SunPath s={s} />
        </div>
      )}

      {/* Sunrise and sunset, the two times people look for first */}
      <div className="grid grid-cols-2 gap-px border-t border-border bg-border">
        {(
          [
            ["up", "Sunrise", s.rise],
            ["down", "Sunset", s.set],
          ] as const
        ).map(([dir, label, t]) => (
          <div key={dir} className="flex items-center gap-3 bg-[var(--surface)] px-4 py-3 sm:px-5">
            <SunHorizonIcon dir={dir} className="size-11 text-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-lg font-semibold tracking-tight tabular-nums">{t != null ? formatClock(t) : "—"}</p>
            </div>
          </div>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-px border-y border-border bg-border">
        <Stat
          label="Daylight"
          value={s.daylight != null ? formatMinutes(s.daylight) : "—"}
          note={change != null && Math.round(change) !== 0 ? `${change > 0 ? "+" : "−"}${formatMinutes(Math.abs(change))} tomorrow` : change != null ? "Same tomorrow" : undefined}
        />
        <Stat
          label="Sunshine"
          value={sunshine != null ? hrs(sunshine) : "—"}
          note={sunshine != null && s.daylight ? `${Math.round(((sunshine * 60) / s.daylight) * 100)}% of daylight` : undefined}
        />
        <Stat label="Solar noon" value={formatClock(s.noon)} note={`Sun peaks at ${Math.max(0, Math.round(s.peak))}°`} />
        <Stat
          label="Golden hour"
          value={s.golden ? formatClock(s.golden.down) : s.peak > 0 ? "All day" : "—"}
          note={s.golden ? `Until sunset · morning till ${formatClock(s.golden.up)}` : s.peak > 0 ? "Sun stays below 6°" : undefined}
        />
        <Stat label="First light" value={s.civil ? formatClock(s.civil.up) : "—"} note="Civil dawn" />
        <Stat label="Dark" value={s.civil ? formatClock(s.civil.down) : "—"} note="Civil dusk" />
      </dl>

      <div className="flex items-center gap-4 px-4 py-4 sm:px-5">
        {/* The moon as it looks tonight, on a night-sky disc in both themes */}
        <span className="relative grid size-20 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,#1a2142,#060912_75%)] shadow-inner ring-1 ring-black/10 dark:ring-white/10">
          <MoonGlyph fraction={s.moon.fraction} className="size-16 drop-shadow-[0_0_12px_rgba(226,232,255,0.35)]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{s.moon.name}</p>
          <p className="text-xs text-muted-foreground">{Math.round(s.moon.illumination * 100)}% illuminated</p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            <span className="whitespace-nowrap" title="Approximate moonrise">Rise ≈ {formatClock(s.moonRise)}</span>
            <span aria-hidden="true"> · </span>
            <span className="whitespace-nowrap" title="Approximate moonset">Set ≈ {formatClock(s.moonSet)}</span>
          </p>
        </div>
        <dl className="shrink-0 text-end text-xs text-muted-foreground">
          <div>
            <dt className="inline">Full moon </dt>
            <dd className="inline font-medium text-foreground">{s.when(s.moon.nextFull)}</dd>
          </div>
          <div className="mt-1">
            <dt className="inline">New moon </dt>
            <dd className="inline font-medium text-foreground">{s.when(s.moon.nextNew)}</dd>
          </div>
        </dl>
      </div>
    </Surface>
  );
}
