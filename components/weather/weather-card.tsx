"use client";

import * as React from "react";
import { CloudOff, MapPin, Navigation, RefreshCw, Search, Sparkles } from "lucide-react";

import { LocalClock } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { Chip, SectionIntro } from "@/components/ui/primitives";
import { SegmentedControl, type SegmentOption } from "@/components/ui/segmented";
import { Instruments } from "@/components/weather/instruments";
import { DailyForecast, HourlyForecast, type UnitFormat } from "@/components/weather/forecast";
import { SunMoon } from "@/components/weather/panels";
import { PlaceSearch } from "@/components/weather/place-search";
import { WeatherIcon } from "@/components/weather/weather-icon";
import { Sky } from "@/components/weather/sky";
import { useSunState } from "@/components/weather/use-sun";
import { WeatherBodySkeleton } from "@/components/weather/weather-skeleton";
import { cToF, formatClock, isoMinutes, kmhToMph, zonedParts } from "@/lib/format";
import { useNow } from "@/hooks/use-now";
import type { LatLon } from "@/hooks/use-queries";
import type { GeoPlace, WeatherData } from "@/lib/types";
import { cn } from "@/lib/utils";
import { describeWeather, forecastWindow, precipOutlook, skyColors } from "@/lib/weather";

export type Units = "c" | "f";
const TEMP_OPTIONS: SegmentOption<Units>[] = [
  { value: "c", label: "°C" },
  { value: "f", label: "°F" },
];

interface Props {
  data: WeatherData | undefined;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  placeLabel: string;
  hasLocation: boolean;
  custom: boolean;
  /** The place is the device's own precise location. */
  precise?: boolean;
  onSelectPlace: (p: GeoPlace | null) => void;
  /** The visitor's detected location, to rank nearby search results first. */
  near?: LatLon | null;
  onRetry: () => void;
  units: Units;
  onUnits: (u: Units) => void;
}

/** Next 2 hours of rain in 15-minute bars (only shown when some is expected). */
function Nowcast({ quarters }: { quarters: WeatherData["nowcast"] }) {
  const max = Math.max(0, ...quarters.map((q) => q.precip));
  if (quarters.length < 2 || max < 0.05) return null;
  const scale = Math.max(0.2, max);
  const clock = (iso: string) => formatClock(isoMinutes(iso));
  return (
    <figure className="mt-4 max-w-xs">
      <figcaption className="mb-1.5 text-[0.7rem] font-semibold tracking-wide text-white/75 uppercase">Precipitation · 15 min intervals</figcaption>
      <div className="flex h-9 items-end gap-1" role="img" aria-label={`Upcoming precipitation, up to ${max.toFixed(1)} mm per 15 minutes`}>
        {quarters.map((q) => (
          <span
            key={q.time}
            title={`${clock(q.time)}: ${q.precip.toFixed(1)} mm`}
            className="grow-y flex-1 rounded-sm bg-sky-200"
            style={{ height: `${q.precip > 0.05 ? Math.max(18, (q.precip / scale) * 100) : 6}%`, opacity: q.precip > 0.05 ? 0.9 : 0.25 }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.7rem] text-white/80 tabular-nums">
        <span>{clock(quarters[0].time)}</span>
        <span>{clock(quarters[quarters.length - 1].time)}</span>
      </div>
    </figure>
  );
}

/** "Tuesday, 25 November" from "2026-11-25". */
function dayTitle(iso: string | undefined) {
  const [y, m, d] = (iso ?? "").split("-").map(Number);
  if (!y || !m || !d) return "Hourly forecast";
  return new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Weather + live local time for the detected or searched place, on a sky that matches the real time of day. */
/**
 * Hourly data from the current hour at the place onwards (re-checked each minute).
 * Guards against any cached response: the first hour shown is always "now".
 */
function useCurrentHours(raw: WeatherData | undefined): WeatherData | undefined {
  const now = useNow(60_000);
  return React.useMemo(() => {
    if (!raw) return undefined;
    if (now === null) return forecastWindow(raw, raw.current.time);
    const p = zonedParts(new Date(now), raw.timezone);
    const pad = (n: number) => String(n).padStart(2, "0");
    return forecastWindow(raw, `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`);
  }, [raw, now]);
}

export default function WeatherCard({ data: raw, isLoading, isError, isFetching, placeLabel, hasLocation, custom, precise = false, onSelectPlace, near, onRetry, units, onUnits: setUnits }: Props) {
  const data = useCurrentHours(raw);
  const s = useSunState(data);

  const fmt = React.useMemo<UnitFormat>(
    () => ({
      t: (c: number) => `${Math.round(units === "c" ? c : cToF(c))}°`,
      tempUnit: units === "c" ? "°C" : "°F",
      windValue: (k: number) => (units === "c" ? k : kmhToMph(k)),
      windUnit: units === "c" ? "km/h" : "mph",
    }),
    [units],
  );
  const { t } = fmt;
  const wind = React.useCallback((k: number) => `${Math.round(fmt.windValue(k))} ${fmt.windUnit}`, [fmt]);

  // Day picked in the 10-day list drives the hourly chart; a new place starts on today.
  const [day, setDay] = React.useState(0);
  const placeKey = data ? `${data.latitude},${data.longitude},${data.daily[0]?.date}` : "";
  const [shownKey, setShownKey] = React.useState(placeKey);
  if (shownKey !== placeKey) {
    setShownKey(placeKey);
    setDay(0);
  }
  const dayHours = React.useMemo(() => {
    if (!data) return [];
    const d = data.daily[day];
    if (day === 0 || !d) return data.hourly.slice(0, 24);
    return data.hourly.filter((h) => h.time.startsWith(d.date));
  }, [data, day]);
  const outlook = React.useMemo(
    () =>
      data
        ? precipOutlook(data.hourly, (iso, withMinutes) => formatClock(isoMinutes(iso), withMinutes ? {} : { minute: undefined }), data.nowcast ?? [])
        : "",
    [data],
  );

  const desc = data ? describeWeather(data.current.code) : null;
  const [c1, c2, c3] = skyColors(desc?.kind ?? "cloud", s?.part ?? "night");
  const busy = isLoading || (!data && !isError && hasLocation);
  const c = data?.current;

  return (
    <section id="weather" aria-labelledby="weather-title" className="lazy-section scroll-mt-4 pt-6 sm:pt-10">
      <SectionIntro
        id="weather-title"
        eyebrow="Weather"
        title="Forecast & local time"
        actionsClassName="flex-wrap justify-between sm:flex-nowrap lg:w-[32rem]"
        actions={
          <>
            <PlaceSearch onSelect={onSelectPlace} custom={custom} near={near} className="w-full sm:min-w-0 sm:flex-1" />
            {/* Unit + refresh wrap together, below the search on the narrowest screens. */}
            <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto">
              <span className="mr-auto text-sm font-medium text-muted-foreground sm:hidden">Temperature</span>
              <SegmentedControl label="Temperature unit" options={TEMP_OPTIONS} value={units} onChange={setUnits} size="md" />
              <Button variant="surface" size="icon" aria-label={isFetching ? "Refreshing weather" : "Refresh weather"} onClick={onRetry} disabled={isFetching}>
                <RefreshCw className={cn(isFetching && "animate-spin")} />
              </Button>
            </div>
          </>
        }
      />

      {busy ? (
        <WeatherBodySkeleton />
      ) : !data || !desc || !s || !c ? (
        <div role={hasLocation ? "alert" : undefined} className="glass flex flex-col items-center rounded-[var(--radius-panel)] px-6 py-14 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-accent text-primary">
            {hasLocation ? <CloudOff className="size-5" aria-hidden="true" /> : <Search className="size-5" aria-hidden="true" />}
          </span>
          <p className="mt-4 font-medium">{hasLocation ? "Weather isn't loading right now" : "Pick a place to see its weather"}</p>
          <p className="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">
            {hasLocation
              ? "The forecast service didn't respond. Your speed test isn't affected."
              : "We couldn't detect your location. Search any city above for its forecast and local time."}
          </p>
          {hasLocation ? (
            <Button size="sm" className="mt-5" onClick={onRetry} disabled={isFetching}>
              <RefreshCw className={cn(isFetching && "animate-spin")} /> Try again
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div data-reveal="stagger" className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
            {/* Now: the one card with the live sky */}
            <div
              className="relative isolate flex min-h-[26rem] flex-col overflow-hidden rounded-[var(--radius-panel)] border border-white/10 p-5 text-white sm:p-6 lg:col-span-5 lg:row-span-2"
              style={{ background: `linear-gradient(180deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)` }}
            >
              <Sky kind={desc.kind} part={s.part} sun={s.sun} night={s.moonSky} moon={s.moon.fraction} windKmh={c.windKmh} direction={c.windDir} cover={c.cloudCover} intensity={desc.intensity} peak={s.peak} />
              <p className="relative z-10 flex items-center gap-1.5 text-sm font-medium text-white/90">
                {custom && !precise ? <MapPin className="size-4 shrink-0" aria-hidden="true" /> : <Navigation className="size-4 shrink-0" aria-hidden="true" />}
                <span className="min-w-0 truncate" title={placeLabel}>{placeLabel}</span>
                <Chip tone="sky" className="ms-1 uppercase">
                  {precise ? "Precise location" : custom ? "Searched" : "Approx. location"}
                </Chip>
              </p>
              <div className="relative z-10 mt-4">
                <p className="mb-2 text-xs font-medium text-white/90">
                  {data.stale || isError ? "Last forecast" : "Local conditions"} · {formatClock(isoMinutes(c.time))}
                </p>
                {/* The live sky behind already shows the conditions, so no separate icon here. */}
                <div className="text-7xl leading-none font-light tracking-tight tabular-nums [text-shadow:0_2px_24px_rgba(0,0,0,0.22)] sm:text-8xl">{t(c.temp)}</div>
                <p className="mt-2 text-lg font-semibold">{c.label ?? desc.label}</p>
                <p className="text-sm text-white/80">
                  Feels like {t(c.feelsLike)}{s.today && <> · H {t(s.today.max)} · L {t(s.today.min)}</>}
                </p>
                {outlook ? (
                  <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-xs font-medium text-white/90">
                    <Sparkles className="size-3.5 text-amber-200" aria-hidden="true" />
                    {outlook}
                  </p>
                ) : null}
                <Nowcast quarters={data.nowcast ?? []} />
              </div>
              <div className="relative z-10 mt-auto pt-6">
                {data.hourly.length >= 5 && (
                  <ol aria-label="Upcoming hours" className="mb-3 grid grid-cols-4 divide-x divide-white/15 rounded-2xl border border-white/15 bg-black/20 py-3 backdrop-blur-sm">
                    {data.hourly.slice(1, 5).map((h) => (
                      <li key={h.time} className="flex flex-col items-center text-xs tabular-nums">
                        {formatClock(isoMinutes(h.time), { minute: undefined })}
                        <span role="img" aria-label={describeWeather(h.code).label}>
                          <WeatherIcon code={h.code} isDay={h.isDay} className="my-1 size-9" />
                        </span>
                        <strong className="text-base font-medium">{t(h.temp)}</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <LocalClock tz={data.timezone} className="tile relative z-10 px-4 py-3" />
            </div>

            <div className="lg:col-span-7">
              <HourlyForecast hours={dayHours} isToday={day === 0 && !data.stale && !isError} title={day === 0 ? "Next 24 hours" : dayTitle(data.daily[day]?.date)} units={fmt} />
            </div>
            <div className="lg:col-span-7">
              <Instruments data={data} sun={s} t={t} wind={wind} />
            </div>
            {data.daily.length ? (
              <div className="lg:col-span-7">
                <DailyForecast days={data.daily} selected={day} onSelect={setDay} current={c.temp} units={fmt} />
              </div>
            ) : null}
            <div className="lg:col-span-5">
              <SunMoon s={s} />
            </div>
          </div>

          {data.stale || isError ? (
            <p role="status" className="mt-4 inline-flex items-center gap-2 rounded-[var(--radius-tile)] border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Showing the last available forecast from {c.time.slice(0, 10)} at {formatClock(isoMinutes(c.time))} local time. It refreshes automatically.
            </p>
          ) : null}
          <p className="mt-4 px-1 text-xs leading-relaxed text-muted-foreground">
            Conditions as of {formatClock(isoMinutes(c.time))} local time · Weather &amp; air quality by{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
              Open-Meteo.com
            </a>{" "}
            (CC BY 4.0) · Place search by Photon, map data ©{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
              OpenStreetMap
            </a>{" "}
            contributors · Icons:{" "}
            <a href="https://github.com/basmilius/weather-icons" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
              Meteocons
            </a>{" "}
            by Bas Milius (MIT)
          </p>
        </>
      )}
    </section>
  );
}
