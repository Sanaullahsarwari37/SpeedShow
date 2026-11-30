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
const H = 168;
const HY = 104; // horizon line
const SKY_TOP = 6;
const GROUND = H - 20; // bottom of the below-horizon area, above the time axis
const DAY = 1440;
const STEP = 10; // minutes per sample
const RAD = Math.PI / 180;

/**
 * The sun's real altitude (degrees) at minute `t`. Altitude follows
 * sin(alt) = A + B·cos(hour angle); today's solar noon, day length and peak altitude
 * fix A and B, so this is exact for the day (apart from refraction near the horizon).
 */
function altitude(t: number, noon: number, daylight: number, peak: number) {
  const c0 = Math.cos((Math.PI * daylight) / DAY);
  const e = (Math.cos((2 * Math.PI * (t - noon)) / DAY) - c0) / (1 - c0);
  return Math.asin(Math.max(-1, Math.min(1, Math.sin(peak * RAD) * e))) / RAD;
}

/** Sky colour by sun altitude: [altitude°, overhead, at the horizon]. */
const SKY: [number, string, string][] = [
  [-18, "#050916", "#0b1230"], // astronomical night
  [-12, "#0a1230", "#1d2152"], // nautical twilight
  [-6, "#16204e", "#553f7e"], // civil dusk: blue hour
  [-2, "#22346f", "#c9705e"], // the warm band at the horizon
  [1, "#2d4f99", "#f3a26b"], // sun on the horizon
  [6, "#3567b8", "#f2c99a"], // golden hour
  [14, "#3a78cc", "#bcd9f0"], // day
  [40, "#2f6fca", "#a3cdf1"], // high sun
];

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const lerp = (a: string, b: string, t: number) => {
  const [p, q] = [hex(a), hex(b)];
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};
function skyAt(alt: number): [string, string] {
  if (alt <= SKY[0][0]) return [SKY[0][1], SKY[0][2]];
  for (let i = 1; i < SKY.length; i++) {
    if (alt <= SKY[i][0]) {
      const t = (alt - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
      return [lerp(SKY[i - 1][1], SKY[i][1], t), lerp(SKY[i - 1][2], SKY[i][2], t)];
    }
  }
  const last = SKY[SKY.length - 1];
  return [last[1], last[2]];
}
/** The path's own colour: moonlit grey below the horizon, orange in golden hour, gold by day. */
const pathColour = (alt: number) => (alt < -0.8 ? "#94a3b8" : alt < 6 ? "#fb923c" : "#fcc419");

/** Fixed star field (deterministic, so server and client agree). */
const STARS = Array.from({ length: 70 }, (_, i) => {
  const r = (k: number) => {
    const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453;
    return v - Math.floor(v);
  };
  return { x: r(1) * W, y: SKY_TOP + 22 + r(2) * (HY - SKY_TOP - 36), size: r(3) > 0.85 ? 0.9 : 0.55 };
});

/** Plain-language height of the sun right now. */
function altitudeLabel(alt: number) {
  const d = Math.round(Math.abs(alt));
  if (alt >= 0.5) return `Sun ${d}° above the horizon`;
  if (alt > -0.5) return "Sun on the horizon";
  if (alt > -6) return `Sun ${d}° below · twilight`;
  if (alt > -18) return `Sun ${d}° below · getting dark`;
  return `Sun ${d}° below the horizon`;
}

function SunPath({ s }: { s: SunState }) {
  const id = useSvgId("sp");
  if (s.rise == null || s.set == null || s.daylight == null) return null;
  const noon = (s.rise + s.set) / 2;
  const peak = Math.max(1, s.peak);
  const daylight = s.daylight;
  const alt = (t: number) => altitude(t, noon, daylight, peak);

  const samples = Array.from({ length: DAY / STEP + 1 }, (_, i) => i * STEP);
  const alts = samples.map(alt);
  // One scale for the whole curve (true proportions), squeezed below the horizon only if it would not fit.
  const low = Math.min(...alts);
  const up = (HY - SKY_TOP - 26) / Math.max(peak, 20);
  const down = Math.min(up, (GROUND - HY - 6) / Math.max(1, -low));
  const x = (t: number) => (t / DAY) * W;
  const yOf = (a: number) => (a >= 0 ? HY - a * up : HY - a * down);

  const line = samples.map((t, i) => `${i ? "L" : "M"}${x(t).toFixed(1)} ${yOf(alts[i]).toFixed(1)}`).join("");
  const now = s.minutes;
  const nowAlt = alt(now);
  const sx = x(now);
  const sy = yOf(nowAlt);
  const isUp = nowAlt > -0.8;
  const skyStops = samples.filter((_, i) => i % 3 === 0).map((t) => ({ o: t / DAY, c: skyAt(alt(t)), a: alt(t) }));
  const halo = { fill: "#fff", stroke: "#000", strokeOpacity: 0.35, strokeWidth: 2.5, paintOrder: "stroke" } as const;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label={`Sun path today. Sunrise ${formatClock(s.rise)}, sunset ${formatClock(s.set)}, highest ${Math.round(peak)}° at ${formatClock(noon)}. ${altitudeLabel(nowAlt)}. ${s.next}.`}
    >
      <defs>
        {/* Sky overhead and sky at the horizon through the day, each from the sun's real altitude */}
        <linearGradient id={`${id}t`} x1="0" x2="1" y1="0" y2="0">
          {skyStops.map((p, i) => (
            <stop key={i} offset={p.o} stopColor={p.c[0]} />
          ))}
        </linearGradient>
        <linearGradient id={`${id}h`} x1="0" x2="1" y1="0" y2="0">
          {skyStops.map((p, i) => (
            <stop key={i} offset={p.o} stopColor={p.c[1]} />
          ))}
        </linearGradient>
        {/* Horizon colour rises from the bottom and fades out overhead */}
        <linearGradient id={`${id}v`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={HY}>
          <rect x="0" y={SKY_TOP} width={W} height={HY - SKY_TOP} fill={`url(#${id}v)`} />
        </mask>
        {/* Stars only where the sky is properly dark */}
        <linearGradient id={`${id}n`} x1="0" x2="1" y1="0" y2="0">
          {skyStops.map((p, i) => (
            <stop key={i} offset={p.o} stopColor="#fff" stopOpacity={Math.max(0, Math.min(1, (-p.a - 8) / 8))} />
          ))}
        </linearGradient>
        <mask id={`${id}s`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={HY}>
          <rect x="0" y="0" width={W} height={HY} fill={`url(#${id}n)`} />
        </mask>
        {/* The path coloured by the light it gives */}
        <linearGradient id={`${id}p`} x1="0" x2={W} y1="0" y2="0" gradientUnits="userSpaceOnUse">
          {samples
            .filter((_, i) => i % 2 === 0)
            .map((t) => (
              <stop key={t} offset={t / DAY} stopColor={pathColour(alt(t))} />
            ))}
        </linearGradient>
        <clipPath id={`${id}e`}>
          <rect x="0" y="0" width={sx} height={H} />
        </clipPath>
        <clipPath id={`${id}f`}>
          <rect x={sx} y="0" width={W - sx} height={H} />
        </clipPath>
        <clipPath id={`${id}c`}>
          <rect x="0" y={SKY_TOP} width={W} height={GROUND - SKY_TOP} rx="12" />
        </clipPath>
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor="#fff4cc" stopOpacity="0.9" />
          <stop offset="0.35" stopColor="#ffcf4d" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffb020" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}d`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1b2130" />
          <stop offset="1" stopColor="#0d1118" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${id}c)`}>
        {/* Sky: overhead colour, then the horizon colour blended up from below */}
        <rect x="0" y={SKY_TOP} width={W} height={HY - SKY_TOP} fill={`url(#${id}t)`} />
        <rect x="0" y={SKY_TOP} width={W} height={HY - SKY_TOP} fill={`url(#${id}h)`} mask={`url(#${id}m)`} />
        <g mask={`url(#${id}s)`} fill="#fff">
          {STARS.map((st, i) => (
            <circle key={i} cx={st.x} cy={st.y} r={st.size} opacity={st.size > 0.6 ? 0.9 : 0.55} />
          ))}
        </g>
        {/* Warm glow on the horizon around a low sun (the ground below covers its lower half) */}
        {nowAlt > -8 && nowAlt < 10 ? <ellipse cx={sx} cy={HY} rx="70" ry="22" fill="#ffb067" opacity={0.4 * (1 - Math.abs(nowAlt - 1) / 10)} /> : null}
        {/* Ground: the sun's path continues below the horizon at night */}
        <rect x="0" y={HY} width={W} height={GROUND - HY} fill={`url(#${id}d)`} />

        {/* Path: travelled part solid, the rest dashed */}
        <path d={line} fill="none" stroke={`url(#${id}p)`} strokeWidth="2.5" strokeLinecap="round" clipPath={`url(#${id}e)`} />
        <path d={line} fill="none" stroke={`url(#${id}p)`} strokeOpacity="0.55" strokeWidth="1.6" strokeDasharray="3 4" clipPath={`url(#${id}f)`} />
        <line x1="0" x2={W} y1={HY} y2={HY} stroke="#fff" strokeOpacity="0.35" />

        {/* Sunrise and sunset on the horizon, labelled inside the sky */}
        {[s.rise, s.set].map((t, i) => (
          <g key={t}>
            <circle cx={x(t)} cy={HY} r="3" fill="#0d1118" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.2" />
            <text x={x(t) + (i ? 7 : -7)} y={HY - 7} textAnchor={i ? "start" : "end"} fontSize="10" fontWeight="600" {...halo}>
              {formatClock(t)}
            </text>
          </g>
        ))}

        {/* Where the sun is now */}
        <line x1={sx} x2={sx} y1={SKY_TOP} y2={GROUND} stroke="#fff" strokeOpacity="0.18" strokeDasharray="2 3" />
        {isUp ? (
          <g>
            <circle cx={sx} cy={sy} r="22" fill={`url(#${id}g)`} />
            <circle cx={sx} cy={sy} r="6.5" fill="url(#wi-sun)" />
          </g>
        ) : (
          <circle cx={sx} cy={sy} r="4.5" fill="#fbbf24" fillOpacity="0.35" stroke="#fbbf24" strokeOpacity="0.75" strokeWidth="1.2" />
        )}

        {/* Live readout */}
        <text x="10" y={SKY_TOP + 15} fontSize="10" fontWeight="600" {...halo}>
          {altitudeLabel(nowAlt)}
        </text>
        <text x={W - 10} y={SKY_TOP + 15} textAnchor="end" fontSize="10" {...halo} fillOpacity="0.8">
          Highest {Math.round(peak)}° at {formatClock(noon)}
        </text>
      </g>

      {/* Time axis */}
      {[0, 360, 720, 1080, 1440].map((t) => (
        <text key={t} x={Math.min(W - 2, Math.max(2, x(t)))} y={H - 4} textAnchor={t === 0 ? "start" : t === 1440 ? "end" : "middle"} fontSize="9" fill="currentColor" fillOpacity="0.6">
          {formatClock(t % DAY, { minute: undefined })}
        </text>
      ))}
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
