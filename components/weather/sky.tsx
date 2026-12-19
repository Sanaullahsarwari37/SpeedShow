"use client";

import * as React from "react";

import { useSvgId } from "@/hooks/use-ui";
import { cssVars } from "@/lib/utils";
import type { DayPart, WeatherKind } from "@/lib/weather";

/**
 * Realistic sky driven by live data:
 *  - cloud count, size and darkness follow the reported cloud cover and condition
 *  - the sun and moon sit where they really are, hidden or glowing through clouds as they would be
 *  - rain / drizzle / snow density follows the reported intensity; storms get lightning bolts
 *  - fog is drifting mist bands; stars only show through clear patches at night
 * Pure CSS/SVG with deterministic positions (no layout shift, no JS animation loop).
 */

const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Sky-arc position (0 = east horizon, 1 = west horizon) as CSS variables for ARC_POS.
 */
const arc = (f: number, height = 1) => cssVars({ "--f": f.toFixed(3), "--s": (Math.sin(Math.PI * f) * height).toFixed(3) });

/** Mix two hex colours (t = 0 → a, 1 → b). */
const mix = (a: string, b: string, t: number, hex = false) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t));
  return hex ? `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}` : `rgb(${c.join(",")})`;
};

/**
 * The sun as a camera sees it: a small near-white disc, a tight bright halo and a wide,
 * faint bloom that lights the sky around it. Low sun turns warm and its bloom spreads.
 * `elevation` is degrees above the horizon.
 */
function SunDisc({ elevation, veiled }: { elevation: number; veiled: boolean }) {
  // 0 at the horizon, 1 from ~25° up.
  const high = Math.min(1, Math.max(0, elevation / 25));
  const core = mix("#ffd9a3", "#fffdf5", high);
  const halo = mix("#ff9a4d", "#fff3c4", high);
  const bloom = mix("#ff8a3d", "#fff1c9", high);
  return (
    <>
      {/* Atmospheric bloom: brightens a wide patch of sky, stronger when the sun is low. */}
      <div
        className="absolute -inset-[140%] rounded-full"
        style={{ background: `radial-gradient(circle, ${bloom} 0%, transparent 60%)`, opacity: (veiled ? 0.22 : 0.3) + (1 - high) * 0.15 }}
      />
      <div className="absolute -inset-[30%] rounded-full" style={{ background: `radial-gradient(circle, ${halo} 0%, transparent 62%)`, opacity: veiled ? 0.5 : 0.65 }} />
      {/* The disc itself; through cloud it is a diffuse bright patch, not a hard edge. */}
      <div
        className="absolute inset-[38%] rounded-full"
        style={{
          background: `radial-gradient(circle, #ffffff 0%, ${core} 55%, ${veiled ? "transparent" : core} 70%, transparent 74%)`,
          boxShadow: veiled ? undefined : `0 0 24px 6px ${halo}`,
          filter: veiled ? "blur(6px)" : undefined,
        }}
      />
    </>
  );
}
/**
 * The arc lives in the open sky at the upper right: its horizon sits above the condition text and
 * the rain outlook, so a rising or setting sun / moon never ends up behind any of the card's text.
 */
const ARC_POS = "left-[calc(62%+var(--f)*30%)] top-[calc(48%-var(--s)*36%)]";

/* ------------------------------------------------------------------ */
/* Moon                                                                */
/* ------------------------------------------------------------------ */

/**
 * Near-side lunar seas (maria), as [x, y, rx, ry, rotation] in units of the radius.
 * Positions follow the real Moon as seen from the northern hemisphere, so the face looks familiar.
 */
const MARIA: [number, number, number, number, number][] = [
  [-0.52, 0.02, 0.3, 0.52, 12], // Oceanus Procellarum
  [-0.26, -0.4, 0.29, 0.25, -10], // Imbrium
  [0.17, -0.38, 0.17, 0.16, 0], // Serenitatis
  [0.33, -0.08, 0.21, 0.17, 20], // Tranquillitatis
  [0.69, -0.3, 0.11, 0.09, 0], // Crisium
  [0.55, 0.16, 0.12, 0.18, -15], // Fecunditatis
  [0.3, 0.32, 0.12, 0.1, 0], // Nectaris
  [-0.15, 0.42, 0.19, 0.13, 10], // Nubium
  [-0.49, 0.43, 0.1, 0.1, 0], // Humorum
  [-0.04, -0.72, 0.42, 0.06, -4], // Frigoris
  [0.0, 0.08, 0.09, 0.07, 0], // Vaporum / Sinus Medii
];
/** Bright young craters: [x, y, r]. Tycho (south) and Copernicus stand out at full moon. */
const CRATERS: [number, number, number][] = [
  [-0.12, 0.72, 0.06],
  [-0.38, -0.08, 0.05],
  [-0.62, -0.14, 0.035],
  [0.08, 0.62, 0.04],
  [0.45, 0.58, 0.035],
  [-0.3, 0.65, 0.03],
  [0.62, -0.02, 0.03],
];

/**
 * The Moon at its real phase: textured face, limb darkening, a soft terminator and faint
 * earthshine on the dark side. `fraction` is the phase 0..1 (0 new, 0.5 full); waxing is lit on the right.
 */
export function MoonGlyph({ fraction, className, ...svg }: { fraction: number; className?: string } & Pick<React.SVGProps<SVGSVGElement>, "x" | "y" | "width" | "height">) {
  const id = useSvgId("mn");
  const r = 10;
  const k = Math.cos(2 * Math.PI * fraction);
  const waxing = fraction < 0.5;
  const inner = waxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  const lit = `M0 ${-r} A${r} ${r} 0 0 ${waxing ? 1 : 0} 0 ${r} A${Math.abs(k) * r} ${r} 0 0 ${inner} 0 ${-r}Z`;
  const face = (
    <>
      <circle r={r} fill={`url(#${id}h)`} />
      <g fill="#868892" filter={`url(#${id}s)`} opacity="0.55">
        {MARIA.map(([x, y, rx, ry, rot], i) => (
          <ellipse key={i} cx={x * r} cy={y * r} rx={rx * r} ry={ry * r} transform={`rotate(${rot} ${x * r} ${y * r})`} />
        ))}
      </g>
      <g>
        {CRATERS.map(([x, y, cr], i) => (
          <circle key={i} cx={x * r} cy={y * r} r={cr * r} fill="#fbfaf5" opacity={i === 0 ? 0.9 : 0.55} />
        ))}
      </g>
      {/* Limb darkening */}
      <circle r={r} fill={`url(#${id}l)`} />
    </>
  );
  return (
    <svg viewBox="-12 -12 24 24" className={className} aria-hidden="true" {...svg}>
      <defs>
        <radialGradient id={`${id}h`} cx="0.42" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#fdfbf4" />
          <stop offset="1" stopColor="#e6e1d5" />
        </radialGradient>
        <radialGradient id={`${id}l`}>
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.24" />
        </radialGradient>
        <filter id={`${id}s`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="0.25" />
        </filter>
        <filter id={`${id}t`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="0.45" />
        </filter>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="-12" y="-12" width="24" height="24">
          <path d={lit} fill="#fff" filter={`url(#${id}t)`} />
        </mask>
        <clipPath id={`${id}c`}>
          <circle r={r} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        {/* Earthshine: the dark side, faintly visible */}
        <g opacity="0.16">{face}</g>
        <g mask={`url(#${id}m)`}>{face}</g>
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Clouds                                                              */
/* ------------------------------------------------------------------ */

type Tone = "white" | "grey" | "rain" | "storm" | "night" | "golden";

/** [lit top, shaded base] per cloud tone. */
const TONE: Record<Tone, [string, string]> = {
  white: ["#ffffff", "#d9e2ee"],
  grey: ["#e9edf2", "#9aa5b4"],
  rain: ["#aeb7c3", "#5f6a7a"],
  storm: ["#6a7184", "#262a38"],
  night: ["#56607c", "#232a42"],
  golden: ["#ffe2cc", "#94809a"],
};

/** Three puff layouts (viewBox 200 × 100), each a list of circles + a flat base. */
const SHAPES: [number, number, number][][] = [
  [[50, 64, 24], [84, 50, 32], [124, 52, 30], [156, 66, 21]],
  [[42, 68, 19], [72, 54, 27], [108, 42, 35], [146, 56, 27], [172, 70, 16]],
  [[62, 62, 23], [96, 50, 30], [132, 60, 23]],
];

function Cloud({ shape, tone, gid, style, className }: { shape: number; tone: Tone; gid: string; style: React.CSSProperties; className?: string }) {
  const [, shade] = TONE[tone];
  const puffs = SHAPES[shape];
  const xs = puffs.map(([x, , r]) => [x - r, x + r]);
  const left = Math.min(...xs.map((p) => p[0]));
  const right = Math.max(...xs.map((p) => p[1]));
  return (
    <svg viewBox="0 0 200 100" className={className} style={style} aria-hidden="true" overflow="visible">
      {/* Torn, fluffy edges: the shape is warped by noise, then softened. */}
      <g filter={`url(#${gid}-fluff)`}>
        <g fill={`url(#${gid}-${tone})`}>
          {puffs.map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
          <rect x={left + 8} y={62} width={right - left - 16} height={24} rx={12} />
        </g>
        {/* Shaded, flatter base and a sunlit crown */}
        <ellipse cx={(left + right) / 2} cy={80} rx={(right - left) / 2 - 8} ry={9} fill={shade} opacity={0.6} />
        <ellipse cx={puffs[1][0] - 6} cy={puffs[1][1] - puffs[1][2] * 0.45} rx={puffs[1][2] * 0.7} ry={puffs[1][2] * 0.32} fill="#fff" opacity={tone === "storm" ? 0.08 : 0.35} />
      </g>
    </svg>
  );
}

/** Hex "#rrggbb" → "r g b" in 0..1, for an feColorMatrix row. */
const rgb01 = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3));

/**
 * A full-width layer of cloud texture: fractal noise turned into a lit cloud colour over
 * a shaded base, thick at the top of the card and thinning towards the horizon.
 * Static, so the browser rasterises it once.
 */
function CloudDeck({ gid, lit, base, dense }: { gid: string; lit: string; base: string; dense: number }) {
  const [lr, lg, lb] = rgb01(lit);
  const [br, bg, bb] = rgb01(base);
  // Alpha from the noise: more contrast and coverage when `dense`.
  const a = (k: number, o: number) => `${(k * (0.7 + dense * 0.6)).toFixed(2)} 0 0 0 ${(o + dense * 0.25).toFixed(2)}`;
  return (
    <svg className="absolute inset-x-0 top-0 h-[78%] w-full" aria-hidden="true" style={{ maskImage: "linear-gradient(to bottom, #000 35%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, #000 35%, transparent)" }}>
      <defs>
        <filter id={`${gid}-deck-base`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.004 0.011" numOctaves="3" seed="11" />
          <feColorMatrix type="matrix" values={`0 0 0 0 ${br} 0 0 0 0 ${bg} 0 0 0 0 ${bb} ${a(2.2, -0.55)}`} />
        </filter>
        <filter id={`${gid}-deck-lit`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.009 0.022" numOctaves="5" seed="4" />
          <feColorMatrix type="matrix" values={`0 0 0 0 ${lr} 0 0 0 0 ${lg} 0 0 0 0 ${lb} ${a(2.8, -1.05)}`} />
          <feGaussianBlur stdDeviation="0.6" />
        </filter>
      </defs>
      <rect width="100%" height="100%" filter={`url(#${gid}-deck-base)`} />
      <rect width="100%" height="100%" filter={`url(#${gid}-deck-lit)`} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

interface SkyProps {
  windKmh: number;
  direction: number;
  kind: WeatherKind;
  part: DayPart;
  /** 0..1 sun progress from sunrise to sunset (null when it's down). */
  sun: number | null;
  /** 0..1 progress of the moon from moonrise to moonset (null while it is down). */
  night: number | null;
  /** Moon phase 0..1. */
  moon: number;
  /** The sun's highest elevation today (degrees): a low winter sun stays low in the card. */
  peak?: number;
  /** Reported cloud cover, %. */
  cover: number;
  /** Precipitation strength 0..1. */
  intensity: number;
}

const STARS = Array.from({ length: 46 }, (_, i) => ({ x: 3 + rnd(i, 1) * 94, y: 3 + rnd(i, 2) * 42, s: rnd(i, 3) > 0.82 ? 2 : 1, d: rnd(i, 4) * 4 }));
const BOLTS = ["M30 0 L18 34 L28 34 L14 70 L40 26 L29 26 L38 0Z", "M24 0 L12 30 L22 30 L8 62 L34 22 L24 22 L32 0Z"];

export const Sky = React.memo(function Sky({ windKmh, direction, kind, part, sun, night, moon, cover, intensity, peak = 60 }: SkyProps) {
  const gid = useSvgId("k");
  const crosswind = -Math.sin(direction * Math.PI / 180) * Math.min(1, windKmh / 35);
  const wet = kind === "rain" || kind === "drizzle";
  const overcast = kind === "cloud" || wet || kind === "storm" || kind === "snow";

  // How the sun / moon / stars come through.
  const bodyOpacity = kind === "clear" ? 1 : kind === "partly" ? 0.9 : kind === "fog" ? 0.35 : overcast && kind !== "storm" && !wet ? 0.22 : 0;
  const starOpacity = kind === "clear" ? 1 : kind === "partly" ? Math.max(0.25, 1 - cover / 100) : 0;

  // Where the sun really is: its height on the arc follows today's peak elevation.
  const arcHeight = Math.min(1, Math.max(0.4, peak / 65));
  const elevation = sun != null ? Math.max(0, peak * Math.sin(Math.PI * sun)) : 0;

  // Cloud field from the real cloud cover.
  const count =
    kind === "clear" ? (cover >= 25 ? 2 : cover >= 10 ? 1 : 0) : kind === "partly" ? Math.min(5, Math.max(2, Math.round(cover / 18))) : kind === "fog" ? 0 : 6;
  const tone: Tone =
    kind === "storm" ? "storm" : part === "night" ? "night" : wet || kind === "snow" ? "rain" : kind === "cloud" ? "grey" : part === "day" ? "white" : "golden";
  const clouds = Array.from({ length: count }, (_, i) => {
    const front = i % 3 === 2;
    const w = overcast ? 46 + rnd(i, 11) * 30 : 30 + rnd(i, 11) * 22;
    return {
      shape: i % 3,
      front,
      style: {
        left: `${(overcast ? -18 + (i / count) * 104 : 4 + rnd(i, 12) * 78) + (rnd(i, 13) - 0.5) * 10}%`,
        top: `${overcast ? -6 + rnd(i, 14) * 30 : 4 + rnd(i, 14) * 34}%`,
        width: `${w}%`,
        opacity: (front ? 0.95 : 0.75) * (part === "night" ? 0.8 : 1),
        animationDuration: `${(60 + rnd(i, 15) * 40) / (1 + Math.min(windKmh, 60) / 12)}s`,
        animationDelay: `${-rnd(i, 16) * 30}s`,
      } as React.CSSProperties,
    };
  });

  // Precipitation density from intensity.
  const precip = kind === "snow" ? "snow" : wet || kind === "storm" ? "rain" : null;
  const drops = precip === "snow" ? Math.round(28 + intensity * 44) : kind === "drizzle" ? Math.round(24 + intensity * 20) : Math.round(40 + intensity * 64);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg width="0" height="0" className="absolute">
        <defs>
          {(Object.keys(TONE) as Tone[]).map((t) => (
            <linearGradient key={t} id={`${gid}-${t}`} x1="0" y1="10" x2="0" y2="92" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={TONE[t][0]} />
              <stop offset="100%" stopColor={TONE[t][1]} />
            </linearGradient>
          ))}
          <filter id={`${gid}-fluff`} x="-15%" y="-25%" width="130%" height="150%">
            <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="7" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="16" xChannelSelector="R" yChannelSelector="G" result="d" />
            <feGaussianBlur in="d" stdDeviation="1.4" />
          </filter>
        </defs>
      </svg>

      {/* Horizon light */}
      <div
        className="absolute inset-x-0 bottom-0 h-1/2"
        style={{
          background:
            part === "day"
              ? "linear-gradient(to top, rgba(255,255,255,0.14), transparent)"
              : part === "night"
                ? "linear-gradient(to top, rgba(99,102,241,0.08), transparent)"
                : "linear-gradient(to top, rgba(251,146,60,0.22), transparent)",
        }}
      />

      {/* Stars through clear patches */}
      {(part === "night" || part === "dusk") && starOpacity > 0
        ? STARS.map((s, i) => (
            <span
              key={i}
              className="star absolute rounded-full bg-white"
              style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, opacity: starOpacity * (s.s > 1 ? 0.95 : 0.55) * (part === "dusk" ? 0.5 : 1), animationDelay: `${s.d}s` }}
            />
          ))
        : null}

      {/* Sun and moon on their real arc */}
      <div className="absolute inset-x-0 top-0 h-72 sm:h-80">
        {sun != null && bodyOpacity > 0 ? (
          <div className={`absolute size-36 -translate-x-1/2 -translate-y-1/2 sm:size-52 ${ARC_POS}`} style={{ ...arc(sun, arcHeight), opacity: bodyOpacity }}>
            <SunDisc elevation={elevation} veiled={kind !== "clear" && kind !== "partly"} />
          </div>
        ) : null}
        {night != null && bodyOpacity > 0 ? (
          <div className={`absolute size-12 -translate-x-1/2 -translate-y-1/2 sm:size-20 ${ARC_POS}`} style={{ ...arc(night, arcHeight * 0.85), opacity: bodyOpacity * (part === "day" ? 0.55 : part === "night" ? 1 : 0.8) }}>
            <div className="absolute -inset-6 rounded-full bg-indigo-200/15 blur-2xl" />
            <MoonGlyph fraction={moon} className="relative size-full drop-shadow-[0_0_24px_rgba(199,210,254,0.55)]" />
          </div>
        ) : null}
      </div>

      {/* Overcast: a textured cloud deck (stratocumulus) behind the individual clouds */}
      {overcast || kind === "fog" ? <CloudDeck gid={gid} lit={mix(TONE[tone][0], TONE[tone][1], 0.45, true)} base={TONE[tone][1]} dense={kind === "storm" || wet ? 1 : kind === "fog" ? 0.55 : 0.8} /> : null}

      {/* Cloud field: back layer, then front layer */}
      <div className="absolute inset-x-0 top-0 h-72 sm:h-80">
        {clouds
          .filter((c) => !c.front)
          .concat(clouds.filter((c) => c.front))
          .map((c, i) => (
            <Cloud key={i} gid={gid} shape={c.shape} tone={tone} style={c.style} className={`absolute will-change-transform ${i % 2 ? "drift-b" : "drift-a"}`} />
          ))}
      </div>

      {/* Fog banks */}
      {kind === "fog"
        ? [22, 42, 62, 80].map((top, i) => (
            <div
              key={top}
              className={`absolute -inset-x-1/4 h-[16%] ${i % 2 ? "drift-b" : "drift-a"}`}
              style={{ top: `${top}%`, background: "linear-gradient(to bottom, transparent, rgba(255,255,255,0.28), transparent)", filter: "blur(10px)" }}
            />
          ))
        : null}

      {/* Rain / drizzle / snow */}
      {precip ? (
        <div className={`precip ${precip}`} style={{ transform: `skewX(${precip === "rain" ? crosswind * 20 : 0}deg)` }}>
          {Array.from({ length: drops }, (_, i) => (
            <i
              key={i}
              style={cssVars({
                  left: `${rnd(i, 5) * 110 - 5}%`,
                  "--d": `${-rnd(i, 6) * 4}s`,
                  "--t":
                    precip === "snow"
                      ? `${4 + rnd(i, 7) * 4}s`
                      : kind === "drizzle"
                        ? `${1.2 + rnd(i, 7) * 0.6}s`
                        : `${0.55 + rnd(i, 7) * 0.35 - intensity * 0.15}s`,
                  "--drift": precip === "snow" ? `${crosswind * 90 + (rnd(i, 8) - 0.5) * 35}px` : "0px",
                  ...(precip === "snow"
                    ? { width: `${2 + rnd(i, 9) * 4}px`, height: `${2 + rnd(i, 9) * 4}px`, opacity: 0.6 + rnd(i, 10) * 0.4 }
                    : kind === "drizzle"
                      ? { height: "9px", opacity: 0.55 }
                      : { height: `${12 + intensity * 12}px`, width: intensity > 0.7 ? "2px" : undefined, opacity: 0.6 + intensity * 0.35 }),
                })}
            />
          ))}
        </div>
      ) : null}

      {/* Thunderstorm */}
      {kind === "storm" ? (
        <>
          <div className="lightning" />
          {BOLTS.map((d, i) => (
            <svg
              key={i}
              viewBox="0 0 48 72"
              className="bolt absolute w-10 sm:w-12"
              style={{ left: i ? "68%" : "22%", top: i ? "14%" : "8%", animationDelay: `${i * 2.6}s` }}
            >
              <path d={d} fill="#fef9c3" />
            </svg>
          ))}
        </>
      ) : null}

      {/* Keep the reading legible over bright clouds and fog. */}
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/45 via-slate-950/15 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />
      <div className={`absolute inset-x-0 top-0 h-3/5 bg-gradient-to-b ${overcast || kind === "fog" ? "from-black/35 via-black/15" : "from-black/20 via-black/5"} to-transparent`} />
    </div>
  );
});
