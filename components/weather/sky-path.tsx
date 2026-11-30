import { MoonGlyph } from "@/components/weather/sky";
import type { SunState } from "@/components/weather/use-sun";
import { useSvgId } from "@/hooks/use-ui";
import { moonAltitude, sunAltitude } from "@/lib/astro";
import { formatClock } from "@/lib/format";

/**
 * Today's sky at the place, drawn from real positions:
 *  - the sun's and the moon's altitude through the local day (computed, not estimated)
 *  - the sky coloured for where the sun is right now, stars once it is properly dark
 *  - a hazy ridge on the horizon, with each body's path continuing below it
 */

const W = 360;
const H = 190;
const HY = 120; // horizon
const GROUND = H - 20; // bottom of the below-horizon area, above the time axis
const DAY = 1440;
const STEP = 10; // minutes per sample

/** Sky colour by sun altitude: [altitude°, overhead, at the horizon]. */
const SKY: [number, string, string][] = [
  [-18, "#04070f", "#0a1128"], // astronomical night
  [-12, "#070d24", "#17204a"], // nautical twilight
  [-6, "#111a45", "#4a3a78"], // blue hour
  [-2, "#1d2d66", "#c06a5a"], // warm band on the horizon
  [1, "#2a4a92", "#f29a62"], // sun on the horizon
  [6, "#3263b4", "#f3c596"], // golden hour
  [14, "#3876ca", "#b9d7f0"], // day
  [40, "#2c6bc7", "#9fcaf0"], // high sun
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
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Fixed star field (deterministic, so server and client agree). */
const STARS = Array.from({ length: 90 }, (_, i) => {
  const r = (k: number) => {
    const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453;
    return v - Math.floor(v);
  };
  return { x: r(1) * W, y: 4 + r(2) * (HY - 16), size: r(3) > 0.9 ? 1 : r(3) > 0.6 ? 0.7 : 0.45, d: r(4) * 4 };
});

/** A low, hazy ridge line just above the horizon. */
const RIDGE = (() => {
  const pts: string[] = [];
  for (let x = 0; x <= W; x += 4) {
    const h = 3.2 + 2.2 * Math.sin(x / 23) + 1.4 * Math.sin(x / 8.5 + 2) + 1.8 * Math.sin(x / 61 + 1);
    pts.push(`${x} ${(HY - Math.max(0.6, h)).toFixed(1)}`);
  }
  return `M0 ${HY}L${pts.join("L")}L${W} ${HY}Z`;
})();

function altitudeLabel(body: "Sun" | "Moon", alt: number) {
  const d = Math.round(Math.abs(alt));
  if (alt >= 0.5) return `${body} ${d}° up`;
  if (alt > -0.5) return `${body} on the horizon`;
  if (body === "Sun" && alt > -6) return `Sun ${d}° below · twilight`;
  return `${body} ${d}° below`;
}

/** Times (minutes) where a sampled altitude curve crosses the horizon going up / down. */
function crossings(alts: number[]) {
  const out: { t: number; up: boolean }[] = [];
  for (let i = 1; i < alts.length; i++) {
    const [a, b] = [alts[i - 1], alts[i]];
    if (a < 0 !== b < 0) out.push({ t: (i - 1 + a / (a - b)) * STEP, up: b > a });
  }
  return out;
}

export function SkyPath({ s }: { s: SunState }) {
  const id = useSvgId("sky");
  const at = (t: number) => s.midnight + t * 60_000;
  const samples = Array.from({ length: DAY / STEP + 1 }, (_, i) => i * STEP);
  // Apparent altitude: the sun's rise/set happens at −0.833° (refraction + disc), so shift it to 0.
  const sunAlts = samples.map((t) => sunAltitude(at(t), s.lat, s.lon) + 0.833);
  const moonAlts = samples.map((t) => moonAltitude(at(t), s.lat, s.lon) + 0.833);

  const now = s.minutes;
  const sunNow = sunAltitude(at(now), s.lat, s.lon) + 0.833;
  const moonNow = moonAltitude(at(now), s.lat, s.lon) + 0.833;

  // One scale for both bodies (true proportions), squeezed below the horizon only if it would not fit.
  const high = Math.max(20, ...sunAlts, ...moonAlts);
  const low = Math.min(...sunAlts, ...moonAlts);
  const up = (HY - 26) / high;
  const down = Math.min(up, (GROUND - HY - 6) / Math.max(1, -low));
  const x = (t: number) => (t / DAY) * W;
  const y = (a: number) => (a >= 0 ? HY - a * up : HY - a * down);
  const line = (alts: number[]) => samples.map((t, i) => `${i ? "L" : "M"}${x(t).toFixed(1)} ${y(alts[i]).toFixed(1)}`).join("");
  const sunLine = line(sunAlts);
  const moonLine = line(moonAlts);

  const sx = x(now);
  const sy = y(sunNow);
  const my = y(moonNow);
  // Keep the moon's disc whole at the very start or end of the day.
  const mx = Math.min(W - 10, Math.max(10, sx));
  const [zenith, horizon] = skyAt(sunNow);
  const stars = clamp01((-sunNow - 6) / 10);
  const warm = sunNow > -10 && sunNow < 12 ? 1 - Math.abs(sunNow - 1) / 11 : 0;
  const lowSun = clamp01(sunNow / 12); // 0 on the horizon → 1 from ~12° up
  const moonCross = crossings(moonAlts);
  const sunCross = crossings(sunAlts);
  const halo = { fill: "#fff", stroke: "#000", strokeOpacity: 0.4, strokeWidth: 2.5, paintOrder: "stroke" } as const;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`Sun and moon today. ${altitudeLabel("Sun", sunNow)}${s.rise != null && s.set != null ? `; sunrise ${formatClock(s.rise)}, sunset ${formatClock(s.set)}` : ""}. ${altitudeLabel("Moon", moonNow)}, ${s.moon.name.toLowerCase()}. ${s.next}.`}
      >
        <defs>
          <linearGradient id={`${id}sky`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={zenith} />
            <stop offset="0.6" stopColor={lerp(zenith, horizon, 0.45)} />
            <stop offset="1" stopColor={horizon} />
          </linearGradient>
          <linearGradient id={`${id}gnd`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={lerp(horizon, "#0b0f16", 0.82)} />
            <stop offset="1" stopColor="#06080d" />
          </linearGradient>
          {/* Daylight under the sun's arc: the day sky, glowing warm towards the horizon */}
          <linearGradient id={`${id}day`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#5b9be0" stopOpacity="0.55" />
            <stop offset="0.7" stopColor="#a9cdef" stopOpacity="0.4" />
            <stop offset="1" stopColor="#ffd7a1" stopOpacity="0.45" />
          </linearGradient>
          <radialGradient id={`${id}warm`}>
            <stop offset="0" stopColor="#ffb36b" stopOpacity="0.75" />
            <stop offset="1" stopColor="#ff8a3d" stopOpacity="0" />
          </radialGradient>
          {/* The sun as a camera sees it: white-hot core, tight halo, wide bloom; warmer when low. */}
          <radialGradient id={`${id}bloom`}>
            <stop offset="0" stopColor={lerp("#ffcf9a", "#fffbe8", lowSun)} stopOpacity="0.9" />
            <stop offset="0.25" stopColor={lerp("#ff9f55", "#ffe38a", lowSun)} stopOpacity="0.45" />
            <stop offset="1" stopColor={lerp("#ff7a2e", "#ffd24d", lowSun)} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}disc`}>
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.6" stopColor={lerp("#ffe2b8", "#fffbea", lowSun)} />
            <stop offset="1" stopColor={lerp("#ffb26b", "#ffe9a3", lowSun)} />
          </radialGradient>
          <radialGradient id={`${id}moonglow`}>
            <stop offset="0" stopColor="#e0e7ff" stopOpacity={0.35 + s.moon.illumination * 0.3} />
            <stop offset="1" stopColor="#e0e7ff" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}frame`}>
            <rect x="0" y="0" width={W} height={GROUND} rx="12" />
          </clipPath>
          <clipPath id={`${id}above`}>
            <rect x="0" y="0" width={W} height={HY} />
          </clipPath>
          <clipPath id={`${id}below`}>
            <rect x="0" y={HY} width={W} height={GROUND - HY} />
          </clipPath>
          <clipPath id={`${id}past`}>
            <rect x="0" y="0" width={sx} height={H} />
          </clipPath>
          <clipPath id={`${id}future`}>
            <rect x={sx} y="0" width={W - sx} height={H} />
          </clipPath>
        </defs>

        <g clipPath={`url(#${id}frame)`}>
          {/* Sky right now */}
          <rect x="0" y="0" width={W} height={HY} fill={`url(#${id}sky)`} />
          {stars > 0 ? (
            <g fill="#fff">
              {STARS.map((st, i) => (
                <circle key={i} className="star" cx={st.x} cy={st.y} r={st.size} opacity={stars * (st.size > 0.8 ? 0.95 : st.size > 0.6 ? 0.7 : 0.45)} style={{ animationDelay: `${st.d}s` }} />
              ))}
            </g>
          ) : null}
          {/* Warm light on the horizon around a low sun */}
          {warm > 0 ? <ellipse cx={sx} cy={HY} rx="120" ry="40" fill={`url(#${id}warm)`} opacity={warm} /> : null}

          {/* Daylight under today's arc */}
          <path d={`${sunLine}L${W} ${HY}L0 ${HY}Z`} fill={`url(#${id}day)`} clipPath={`url(#${id}above)`} />

          {/* Paths in the sky: travelled part solid, the rest fainter */}
          <g clipPath={`url(#${id}above)`} fill="none" strokeLinecap="round">
            <path d={moonLine} stroke="#dbe2f0" strokeWidth="1.6" strokeDasharray="0.1 4.2" clipPath={`url(#${id}past)`} />
            <path d={moonLine} stroke="#dbe2f0" strokeOpacity="0.45" strokeWidth="1.6" strokeDasharray="0.1 4.2" clipPath={`url(#${id}future)`} />
            <path d={sunLine} stroke="#fcc419" strokeWidth="2.4" clipPath={`url(#${id}past)`} />
            <path d={sunLine} stroke="#fcc419" strokeOpacity="0.5" strokeWidth="1.6" strokeDasharray="3 4" clipPath={`url(#${id}future)`} />
          </g>

          {/* Land: a hazy ridge on the horizon, then the ground */}
          <path d={RIDGE} fill={lerp(horizon, "#0b0f16", 0.6)} />
          <rect x="0" y={HY} width={W} height={GROUND - HY} fill={`url(#${id}gnd)`} />
          <line x1="0" x2={W} y1={HY} y2={HY} stroke="#fff" strokeOpacity="0.22" />

          {/* Below the horizon: where each body is while it is down */}
          <g clipPath={`url(#${id}below)`} fill="none" strokeLinecap="round">
            <path d={sunLine} stroke="#94a3b8" strokeOpacity="0.55" strokeWidth="1.3" strokeDasharray="3 4" />
            <path d={moonLine} stroke="#94a3b8" strokeOpacity="0.4" strokeWidth="1.3" strokeDasharray="0.1 4.2" />
          </g>

          {/* Sunrise / sunset on the horizon, labelled in the sky */}
          {sunCross.map(({ t, up: rising }) => (
            <g key={`s${t}`}>
              <circle cx={x(t)} cy={HY} r="2.8" fill="#0d1118" stroke="#fcc419" strokeWidth="1.2" />
              <text x={x(t) + (rising ? -6 : 6)} y={HY - 7} textAnchor={rising ? "end" : "start"} fontSize="10" fontWeight="600" {...halo}>
                {formatClock(Math.round(t))}
              </text>
            </g>
          ))}
          {/* Moonrise / moonset, labelled under the horizon */}
          {moonCross.map(({ t, up: rising }) => (
            <g key={`m${t}`}>
              <circle cx={x(t)} cy={HY} r="2.4" fill="#0d1118" stroke="#dbe2f0" strokeWidth="1" />
              <text x={x(t)} y={HY + 13} textAnchor={x(t) < 30 ? "start" : x(t) > W - 30 ? "end" : "middle"} fontSize="9" fill="#dbe2f0" fillOpacity="0.85">
                {rising ? "↑" : "↓"} {formatClock(Math.round(t))}
              </text>
            </g>
          ))}

          {/* Now */}
          <line x1={sx} x2={sx} y1="0" y2={GROUND} stroke="#fff" strokeOpacity="0.16" strokeDasharray="2 3" />

          {/* The moon at its real phase */}
          {moonNow > -0.5 ? (
            <g>
              <circle cx={mx} cy={my} r="20" fill={`url(#${id}moonglow)`} />
              <MoonGlyph fraction={s.moon.fraction} x={mx - 9} y={my - 9} width="18" height="18" />
            </g>
          ) : (
            <circle cx={mx} cy={my} r="3.5" fill="#cbd5e1" fillOpacity="0.25" stroke="#cbd5e1" strokeOpacity="0.6" strokeWidth="1" />
          )}

          {/* The sun */}
          {sunNow > -0.5 ? (
            <g>
              <circle cx={sx} cy={sy} r="34" fill={`url(#${id}bloom)`} />
              <circle cx={sx} cy={sy} r="7" fill={`url(#${id}disc)`} />
            </g>
          ) : (
            <circle cx={sx} cy={sy} r="4.5" fill="#fbbf24" fillOpacity="0.3" stroke="#fbbf24" strokeOpacity="0.75" strokeWidth="1.2" />
          )}

          {/* Live readout */}
          <circle cx="13" cy="13.5" r="3" fill="#fcc419" />
          <text x="20" y="17" fontSize="10" fontWeight="600" {...halo}>
            {altitudeLabel("Sun", sunNow)}
          </text>
          <text x={W - 10} y="17" textAnchor="end" fontSize="10" fontWeight="600" {...halo}>
            {altitudeLabel("Moon", moonNow)}
          </text>
        </g>

        {/* Time axis */}
        {[0, 360, 720, 1080, 1440].map((t) => (
          <text key={t} x={Math.min(W - 2, Math.max(2, x(t)))} y={H - 4} textAnchor={t === 0 ? "start" : t === 1440 ? "end" : "middle"} fontSize="9" fill="currentColor" fillOpacity="0.6">
            {formatClock(t % DAY, { minute: undefined })}
          </text>
        ))}
      </svg>
      <figcaption className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.7rem] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-amber-400" /> Sun
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-4 border-t-2 border-dotted border-slate-400" /> Moon
        </span>
        <span>Solid: so far today · faded: still to come</span>
      </figcaption>
    </figure>
  );
}
