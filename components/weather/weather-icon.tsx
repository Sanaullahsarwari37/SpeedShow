import * as React from "react";

import { describeWeather, iconName } from "@/lib/weather";
import { cn } from "@/lib/utils";

/**
 * Weather icons from Meteocons by Bas Milius (MIT, https://github.com/basmilius/weather-icons),
 * served from /public/weather-icons. Each icon exists twice:
 *   /weather-icons/<name>.svg         animated (SMIL), for the large "now" icon
 *   /weather-icons/static/<name>.svg  the same artwork without animation, for lists and
 *                                     for visitors who prefer reduced motion
 */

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
  return <MeteoIcon name={iconName(code, isDay)} alt={describeWeather(code).label} animated={animated} className={className} />;
});

/** Sunrise / sunset glyph. */
export function SunHorizonIcon({ dir, className }: { dir: "up" | "down"; className?: string }) {
  return <MeteoIcon name={dir === "up" ? "sunrise" : "sunset"} animated className={className} />;
}
