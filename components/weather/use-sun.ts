"use client";

import * as React from "react";

import { useNow } from "@/hooks/use-now";
import { moonAltitude, moonPhase, SUN_ELEVATION, sunAltitude, sunDay } from "@/lib/astro";
import { formatClock, formatMinutes, formatZoned, isoMinutes, zonedMinutes, zonedParts } from "@/lib/format";
import type { WeatherData, WeatherDay } from "@/lib/types";
import { dayPart } from "@/lib/weather";

/** Moon centre (topocentric) at moonrise: its upper limb touches the horizon, lifted by refraction. */
const MOON_HORIZON = -0.833;

const dateKey = (p: { year: number; month: number; day: number }) => `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;

/**
 * Where the sun and moon are right now at the place, updated once a minute
 * (not every second, so the whole weather card doesn't re-render per tick).
 */
export function useSunState(data: WeatherData | undefined, includeEvents: boolean) {
  const now = useNow(60_000);
  return React.useMemo(() => {
    if (!data) return null;
    const tz = data.timezone;
    const p = now !== null ? zonedParts(new Date(now), tz) : null;
    const localDate = p ? dateKey(p) : data.current.time.slice(0, 10);
    const idx = data.daily.findIndex((d) => d.date === localDate);
    const today: WeatherDay | undefined = data.daily[idx];
    const minutes = now !== null ? zonedMinutes(new Date(now), tz) : (isoMinutes(data.current.time) ?? 720);
    // Sun events from the orbital formulas; Open-Meteo's sunrise / sunset win when present.
    const [y, mo, d] = localDate.split("-").map(Number);
    const astro = sunDay(data.latitude, data.longitude, y, mo, d);
    const local = (ms: number) => zonedMinutes(new Date(ms), tz);
    const between = (e: number) => {
      const t = astro.at(e);
      return t ? { up: local(t.up), down: local(t.down) } : null;
    };
    const riseSet = between(SUN_ELEVATION.riseSet);
    const rise = isoMinutes(today?.sunrise) ?? riseSet?.up ?? null;
    const set = isoMinutes(today?.sunset) ?? riseSet?.down ?? null;
    const tomorrowKey = new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10);
    const tomorrow = data.daily.find((day) => day.date === tomorrowKey);
    const nextRise = isoMinutes(tomorrow?.sunrise) ?? rise;
    const part = dayPart(minutes, rise, set, data.current.isDay);
    const polar = rise == null || set == null || set <= rise;
    const isUp = polar ? data.current.isDay : minutes >= rise && minutes < set;

    let sun: number | null = isUp ? 0.5 : null;
    let night: number | null = isUp ? null : 0.5;
    let next = isUp ? "Polar day" : "Polar night";
    if (!polar) {
      if (isUp) {
        sun = (minutes - rise) / (set - rise);
        next = `Sunset in ${formatMinutes(set - minutes)}`;
      } else {
        // Night runs from sunset to the next sunrise, possibly across midnight.
        const length = 1440 - set + (nextRise ?? rise);
        night = Math.min(1, (minutes >= set ? minutes - set : 1440 - set + minutes) / length);
        next = `Sunrise in ${formatMinutes(minutes < rise ? rise - minutes : 1440 - minutes + (nextRise ?? rise))}`;
      }
    }
    const at = now ?? Date.parse(data.updatedAt);
    const moon = moonPhase(at);
    // The moon from its real position: rise / set are horizon crossings of its computed altitude.
    const { latitude: lat, longitude: lon } = data;
    const midnight = Math.floor(at / 60_000) * 60_000 - minutes * 60_000;
    const moonUp = (t: number) => moonAltitude(t, lat, lon) > MOON_HORIZON;
    /** First horizon crossing from `from` stepping by `step` ms (sign gives direction), refined to the minute. */
    const crossing = (from: number, step: number, limit: number) => {
      const start = moonUp(from);
      for (let t = from + step; Math.abs(t - from) <= limit; t += step) {
        if (moonUp(t) !== start) {
          let [a, b] = [t - step, t];
          while (Math.abs(b - a) > 60_000) {
            const mid = (a + b) / 2;
            if (moonUp(mid) === start) a = mid;
            else b = mid;
          }
          return b;
        }
      }
      return null;
    };
    const STEP = 10 * 60_000;
    const DAY = 1440 * 60_000;
    // Today's moonrise / moonset (local day), if they happen.
    const dayEvent = (rising: boolean) => {
      for (let t = midnight; t < midnight + DAY; t += STEP) {
        if (!moonUp(t) === rising && moonUp(t + STEP) === rising) {
          const c = crossing(t, STEP, STEP);
          return c != null ? Math.round((c - midnight) / 60_000) : null;
        }
      }
      return null;
    };
    let moonSky: number | null = null;
    if (moon.illumination > 0.04 && moonUp(at)) {
      const since = crossing(at, -STEP, DAY);
      const until = crossing(at, STEP, DAY);
      moonSky = since != null && until != null ? (at - since) / (until - since) : 0.5;
    }
    const tRise = isoMinutes(tomorrow?.sunrise);
    const tSet = isoMinutes(tomorrow?.sunset);
    return {
      part,
      cloudCover: data.current.cloudCover,
      sun,
      night,
      rise,
      set,
      polar,
      isUp,
      next,
      daylight: polar ? null : set - rise,
      /** Tomorrow's daylight minus today's, minutes (null when unknown). */
      daylightChange: !polar && tRise != null && tSet != null && tSet > tRise ? tSet - tRise - (set - rise) : null,
      /** Minutes since local midnight at the place. */
      minutes,
      /** 0..1 progress of the moon across the sky (moonrise → moonset), null while it is down. */
      moonSky,
      /** Moonrise / moonset today (local minutes), null on a day without one. */
      moonRise: includeEvents ? dayEvent(true) : null,
      moonSet: includeEvents ? dayEvent(false) : null,
      /** The place, and its local midnight (UTC ms), for plotting the sun and moon through the day. */
      lat,
      lon,
      midnight,
      /** Solar noon (local minutes) and the sun's highest elevation today. */
      noon: local(astro.noon),
      peak: astro.peak,
      sunElevation: sunAltitude(at, lat, lon),
      moonElevation: moonAltitude(at, lat, lon),
      /** Sun below 6°: morning golden hour ends at `up`, evening one starts at `down`. */
      golden: between(SUN_ELEVATION.golden),
      /** Civil twilight: first light (`up`) and dark (`down`). */
      civil: between(SUN_ELEVATION.civil),
      moon,
      /** "today 3:59 PM", "tomorrow" or "Sat, 6 Dec", in the place's time zone. */
      when: (ms: number) => {
        const at = zonedParts(new Date(ms), tz);
        const ahead = Math.round((Date.UTC(at.year, at.month - 1, at.day) - Date.UTC(y, mo - 1, d)) / 86_400_000);
        if (ahead <= 0) return `today ${formatClock(at.hour * 60 + at.minute)}`;
        if (ahead === 1) return `tomorrow ${formatClock(at.hour * 60 + at.minute)}`;
        return formatZoned(new Date(ms), tz, { weekday: "short", day: "numeric", month: "short" });
      },
      today,
    };
  }, [data, now, includeEvents]);
}

export type SunState = NonNullable<ReturnType<typeof useSunState>>;
