import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Weather icons from Meteocons by Bas Milius (MIT, https://github.com/basmilius/weather-icons),
 * served from /public/weather-icons. Each icon exists twice:
 *   /weather-icons/<name>.svg         animated (SMIL), for the large "now" icon
 *   /weather-icons/static/<name>.svg  the same artwork without animation, for lists and
 *                                     for visitors who prefer reduced motion
 */

/** WMO weather code → Meteocons icon name (day / night variants where they exist). */
export function iconName(code: number, isDay = true): string {
  const dn = isDay ? "day" : "night";
  switch (code) {
    case 0:
      return `clear-${dn}`;
    case 1:
    case 2:
      return `partly-cloudy-${dn}`;
    case 3:
      return `overcast-${dn}`;
    case 45:
      return `fog-${dn}`;
    case 48:
      return "fog";
    case 51:
      return `partly-cloudy-${dn}-drizzle`;
    case 53:
    case 55:
      return "drizzle";
    case 56:
    case 57:
    case 66:
    case 67:
      return "sleet";
    case 61:
    case 63:
    case 65:
      return "rain";
    case 71:
    case 73:
    case 75:
    case 77:
      return "snow";
    case 80:
    case 81:
      return `partly-cloudy-${dn}-rain`;
    case 82:
      return "rain";
    case 85:
    case 86:
      return `partly-cloudy-${dn}-snow`;
    case 95:
      return `thunderstorms-${dn}-rain`;
    case 96:
    case 99:
      return "hail";
    default:
      return "not-available";
  }
}

const src = (name: string, animated: boolean) => (animated ? `/weather-icons/${name}.svg` : `/weather-icons/static/${name}.svg`);

/**
 * A Meteocons glyph by name. `animated` plays its built-in animation, except for visitors
 * who ask for reduced motion (the <picture> swaps in the still version for them).
 */
export function MeteoIcon({ name, animated = false, className, alt = "" }: { name: string; animated?: boolean; className?: string; alt?: string }) {
  // Icons with dark-grey line work get a light-line twin ("<name>-dark") for the dark theme.
  if (DARK_LINES.has(name)) {
    return (
      <>
        <Glyph name={name} animated={animated} alt={alt} className={cn("dark:hidden", className)} />
        <Glyph name={`${name}-dark`} animated={animated} alt="" className={cn("hidden dark:block", className)} />
      </>
    );
  }
  return <Glyph name={name} animated={animated} alt={alt} className={className} />;
}

const DARK_LINES = new Set(["barometer", "not-available", "sunrise", "sunset", "uv-index"]);

function Glyph({ name, animated, className, alt }: { name: string; animated: boolean; className?: string; alt: string }) {
  const img = (
    <img src={src(name, animated)} alt={alt} aria-hidden={alt ? undefined : true} draggable={false} decoding="async" loading="lazy" className={cn("shrink-0 select-none", className)} />
  );
  if (!animated) return img;
  return (
    <picture className="contents">
      <source srcSet={src(name, false)} media="(prefers-reduced-motion: reduce)" />
      {img}
    </picture>
  );
}

/** Weather icon for a WMO code (day or night variant). */
export const WeatherIcon = React.memo(function WeatherIcon({ code, isDay = true, animated = false, className }: { code: number; isDay?: boolean; animated?: boolean; className?: string }) {
  return <MeteoIcon name={iconName(code, isDay)} animated={animated} className={className} />;
});

/** Sunrise / sunset glyph. */
export function SunHorizonIcon({ dir, className }: { dir: "up" | "down"; className?: string }) {
  return <MeteoIcon name={dir === "up" ? "sunrise" : "sunset"} animated className={className} />;
}

/** Shared SVG gradient for the sun drawn in the sun-path chart. */
export function WeatherIconDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="wi-sun" cx="0.42" cy="0.38" r="0.62">
          <stop offset="0" stopColor="#fffbea" />
          <stop offset="0.45" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
      </defs>
    </svg>
  );
}
