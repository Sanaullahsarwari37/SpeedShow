import * as React from "react";

import { describeWeather } from "@/lib/weather";
import { cn } from "@/lib/utils";

/**
 * Illustrated weather icons: shaded sun, moon, clouds, drops, flakes, hail and lightning.
 *
 * Gradients and shadows live once in <WeatherIconDefs /> (rendered by the weather card), so
 * the ~40 icons in the forecast share them instead of each carrying its own <defs>.
 * Every shape is drawn in a 64 × 64 box; gradients use user-space units, so a cloud
 * scaled or moved with a transform keeps its light top and shaded base.
 */

/* ------------------------------------------------------------------ */
/* Shared definitions                                                  */
/* ------------------------------------------------------------------ */

export function WeatherIconDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="wi-sun" cx="0.42" cy="0.38" r="0.62">
          <stop offset="0" stopColor="#fffbea" />
          <stop offset="0.45" stopColor="#ffd84d" />
          <stop offset="1" stopColor="#ffa81a" />
        </radialGradient>
        <radialGradient id="wi-sun-glow">
          <stop offset="0.35" stopColor="#ffc93c" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffb020" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="wi-moon" cx="0.3" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#fffdf3" />
          <stop offset="0.5" stopColor="#dedcd3" />
          <stop offset="1" stopColor="#8f96aa" />
        </radialGradient>
        <radialGradient id="wi-moon-glow">
          <stop offset="0.55" stopColor="#c7d2fe" stopOpacity="0.28" />
          <stop offset="1" stopColor="#c7d2fe" stopOpacity="0" />
        </radialGradient>
        {/* Clouds: lit top → shaded base, three weights. */}
        <linearGradient id="wi-cloud" gradientUnits="userSpaceOnUse" x1="0" y1="16" x2="0" y2="49">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#eef2f7" />
          <stop offset="1" stopColor="#a5b1c2" />
        </linearGradient>
        <linearGradient id="wi-cloud-grey" gradientUnits="userSpaceOnUse" x1="0" y1="16" x2="0" y2="49">
          <stop offset="0" stopColor="#e7ebf1" />
          <stop offset="0.6" stopColor="#b3bdcb" />
          <stop offset="1" stopColor="#7d8899" />
        </linearGradient>
        <linearGradient id="wi-cloud-dark" gradientUnits="userSpaceOnUse" x1="0" y1="16" x2="0" y2="49">
          <stop offset="0" stopColor="#9aa3b5" />
          <stop offset="0.6" stopColor="#5d667a" />
          <stop offset="1" stopColor="#353b4b" />
        </linearGradient>
        <linearGradient id="wi-drop" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#b8e6ff" />
          <stop offset="1" stopColor="#2b86e8" />
        </linearGradient>
        <linearGradient id="wi-bolt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff7b8" />
          <stop offset="0.5" stopColor="#ffcf2e" />
          <stop offset="1" stopColor="#ff9a0a" />
        </linearGradient>
        <radialGradient id="wi-ice" cx="0.35" cy="0.35">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#bfdcf5" />
        </radialGradient>
        <linearGradient id="wi-mist" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#94a3b8" stopOpacity="0.15" />
          <stop offset="0.5" stopColor="#94a3b8" stopOpacity="0.85" />
          <stop offset="1" stopColor="#94a3b8" stopOpacity="0.15" />
        </linearGradient>
        {/* Soft contact shadow: separates a white cloud from a white card. */}
        <filter id="wi-shadow" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="1.4" floodColor="#0f172a" floodOpacity="0.3" />
        </filter>
        <filter id="wi-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="0" stdDeviation="1.8" floodColor="#ffd23f" floodOpacity="0.9" />
        </filter>
      </defs>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Elements                                                            */
/* ------------------------------------------------------------------ */

type Shade = "light" | "grey" | "dark";
const CLOUD_FILL: Record<Shade, string> = { light: "url(#wi-cloud)", grey: "url(#wi-cloud-grey)", dark: "url(#wi-cloud-dark)" };

/** A cumulus cloud spanning roughly x 11–56, y 17–48 before its transform. */
function Cloud({ shade = "light", transform }: { shade?: Shade; transform?: string }) {
  return (
    <g transform={transform} filter="url(#wi-shadow)">
      <g fill={CLOUD_FILL[shade]}>
        <circle cx="21" cy="36" r="9.5" />
        <circle cx="33" cy="29.5" r="12.5" />
        <circle cx="45.5" cy="35" r="10" />
        <rect x="11" y="34" width="45" height="14" rx="7" />
      </g>
      {/* Sunlit crown */}
      <ellipse cx="29.5" cy="23.5" rx="6.5" ry="3.2" fill="#fff" opacity={shade === "dark" ? 0.12 : 0.45} />
    </g>
  );
}

function Sun({ cx = 32, cy = 32, r = 12 }: { cx?: number; cy?: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r * 1.85} fill="url(#wi-sun-glow)" />
      <circle cx={cx} cy={cy} r={r} fill="url(#wi-sun)" />
    </g>
  );
}

/** A waxing-crescent-shaped moon with a few craters and a faint halo. */
function Moon({ cx = 32, cy = 32, r = 14 }: { cx?: number; cy?: number; r?: number }) {
  const tx = cx + r * 0.5;
  const ty = cy - r * 0.866;
  const by = cy + r * 0.866;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r * 1.45} fill="url(#wi-moon-glow)" />
      <path d={`M${tx} ${ty}A${r} ${r} 0 1 0 ${tx} ${by}A${r * 0.95} ${r * 0.95} 0 0 1 ${tx} ${ty}Z`} fill="url(#wi-moon)" stroke="#7c8399" strokeOpacity="0.7" strokeWidth="0.7" />
      <g fill="#8d93a6" opacity="0.35">
        <circle cx={cx - r * 0.55} cy={cy - r * 0.25} r={r * 0.13} />
        <circle cx={cx - r * 0.35} cy={cy + r * 0.38} r={r * 0.09} />
        <circle cx={cx - r * 0.72} cy={cy + r * 0.2} r={r * 0.07} />
      </g>
    </g>
  );
}

function Drop({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(14) scale(${s})`}>
      <path d="M0 -5.5C1.9 -2.4 3 -0.7 3 1.2A3 3 0 0 1 -3 1.2C-3 -0.7 -1.9 -2.4 0 -5.5Z" fill="url(#wi-drop)" />
    </g>
  );
}

function Flake({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g stroke="#7fb6e6" strokeWidth="1.3" strokeLinecap="round">
        <path d="M0 -4V4M-3.5 -2L3.5 2M-3.5 2L3.5 -2" />
        <circle r="1.3" fill="#eaf6ff" stroke="none" />
      </g>
    </g>
  );
}

function Hail({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r="2.3" fill="url(#wi-ice)" stroke="#8fb9de" strokeWidth="0.6" />;
}

function Bolt({ transform }: { transform?: string }) {
  return <path transform={transform} d="M33 37L24 51H31L27 62L40 46H33L37 37Z" fill="url(#wi-bolt)" filter="url(#wi-glow)" />;
}

/* ------------------------------------------------------------------ */
/* Scenes                                                              */
/* ------------------------------------------------------------------ */

/** Cloud raised to make room for what falls out of it. */
const UP = "translate(0 -8)";
/** Smaller cloud in front of a sun or moon. */
const FRONT = "translate(13 13) scale(0.78)";

function Scene({ code, isDay }: { code: number; isDay: boolean }) {
  const { kind, intensity } = describeWeather(code);
  const Body = isDay ? Sun : Moon;
  const showers = code >= 80 && code <= 86;
  const freezing = code === 56 || code === 57 || code === 66 || code === 67;
  const hail = code === 96 || code === 99;

  switch (kind) {
    case "clear":
      return code === 1 ? (
        <>
          <Body cx={30} cy={29} r={isDay ? 13 : 15} />
          <Cloud transform="translate(25 25) scale(0.58)" />
        </>
      ) : isDay ? (
        <Sun r={14} />
      ) : (
        <Moon r={17} />
      );
    case "partly":
      return (
        <>
          <Body cx={24} cy={23} r={isDay ? 11.5 : 13} />
          <Cloud transform={FRONT} />
        </>
      );
    case "cloud":
      return (
        <>
          <Cloud shade="grey" transform="translate(17 -2) scale(0.72)" />
          <Cloud transform="translate(-3 6) scale(0.95)" />
        </>
      );
    case "fog":
      return (
        <>
          <Cloud shade="grey" transform="translate(4 -6) scale(0.9)" />
          {[44, 51, 58].map((y, i) => (
            <rect key={y} x={10 + i * 3} y={y - 2} width={44 - i * 6} height="3.6" rx="1.8" fill="url(#wi-mist)" />
          ))}
        </>
      );
    case "drizzle":
    case "rain": {
      const heavy = kind === "rain" && intensity >= 0.75;
      const drops =
        kind === "drizzle"
          ? [[24, 50], [33, 54], [42, 50]]
          : heavy
            ? [[20, 49], [28, 55], [36, 49], [44, 55], [32, 61], [24, 61]]
            : [[23, 50], [32, 56], [41, 50], [27, 60]];
      return (
        <>
          {showers && isDay ? <Sun cx={47} cy={12} r={9.5} /> : null}
          <Cloud shade={heavy ? "dark" : "grey"} transform={UP} />
          {drops.map(([x, y], i) => (
            <Drop key={i} x={x} y={y} s={kind === "drizzle" ? 0.7 : heavy ? 1.05 : 0.9} />
          ))}
          {freezing ? <Hail x={45} y={58} /> : null}
        </>
      );
    }
    case "snow": {
      const flakes = intensity >= 0.75 ? [[21, 50], [30, 56], [39, 50], [47, 56], [25, 61], [36, 61]] : [[23, 50], [33, 55], [43, 50], [28, 60]];
      return (
        <>
          {showers && isDay ? <Sun cx={47} cy={12} r={9.5} /> : null}
          <Cloud shade="grey" transform={UP} />
          {flakes.map(([x, y], i) => (
            <Flake key={i} x={x} y={y} s={0.95} />
          ))}
        </>
      );
    }
    case "storm":
      return (
        <>
          <Cloud shade="dark" transform="translate(0 -9)" />
          <Bolt transform="translate(0 -5)" />
          {hail ? (
            <>
              <Hail x={20} y={52} />
              <Hail x={45} y={54} />
              <Hail x={40} y={61} />
            </>
          ) : (
            <>
              <Drop x={20} y={52} s={0.85} />
              <Drop x={45} y={52} s={0.85} />
            </>
          )}
        </>
      );
  }
}

/** Weather icon for a WMO code (day or night variant). */
export const WeatherIcon = React.memo(function WeatherIcon({ code, isDay = true, className }: { code: number; isDay?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0 overflow-visible", className)} aria-hidden="true" focusable="false">
      <Scene code={code} isDay={isDay} />
    </svg>
  );
});

/**
 * Sunrise / sunset: half a sun on the horizon with its glow, an arrow for the direction,
 * and a warmer cast at sunset. Uses the shared gradients, like the weather icons.
 */
export function SunHorizonIcon({ dir, className }: { dir: "up" | "down"; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0 overflow-visible", className)} aria-hidden="true" focusable="false">
      <path d="M10 44A22 22 0 0 1 54 44Z" fill="url(#wi-sun-glow)" />
      <path d="M19 44A13 13 0 0 1 45 44Z" fill="url(#wi-sun)" />
      {dir === "down" ? <path d="M19 44A13 13 0 0 1 45 44Z" fill="#ff6a2b" opacity="0.32" /> : null}
      <rect x="8" y="44" width="48" height="2.6" rx="1.3" fill="currentColor" opacity="0.4" />
      <rect x="16" y="50" width="32" height="2" rx="1" fill="currentColor" opacity="0.18" />
      <path
        d={dir === "up" ? "M26 19L32 13L38 19M32 13V26" : "M26 20L32 26L38 20M32 26V13"}
        fill="none"
        stroke="#f59e0b"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
