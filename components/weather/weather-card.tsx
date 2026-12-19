"use client";

import * as React from "react";
import { CloudSun, CloudOff, MapPin, Navigation, RefreshCw, Search } from "lucide-react";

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
import { describeWeather, forecastWindow, precipOutlook, skyColors, tempGradient, rangePercent } from "@/lib/weather";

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
      <div className="flex h-10" role="group" aria-label={`Upcoming precipitation, up to ${max.toFixed(1)} mm per 15 minutes`}>
        {quarters.map((q) => {
          const label = `${clock(q.time)}: ${q.precip.toFixed(2)} mm`;
          return (
            <button type="button" key={q.time} aria-label={label} data-tip={label} data-tip-toggle=""
              className="flex flex-1 items-end rounded px-0.5 hover:bg-white/15 focus-visible:outline-white">
              <span className="grow-y w-full rounded-sm bg-sky-200"
                style={{ height: `${q.precip > 0 ? Math.max(12, (q.precip / scale) * 100) : 6}%`, opacity: q.precip > 0 ? 0.9 : 0.25 }} />
            </button>
          );
        })}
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
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const day = data?.daily.findIndex((d) => d.date === (selectedDate ?? s?.today?.date)) ?? -1;
  const date = day < 0 ? null : data?.daily[day]?.date;
  const upcoming = !date || date === s?.today?.date;
  const dayHours = React.useMemo(() => {
    if (!data) return [];
    return upcoming || !date ? data.hourly.slice(0, 24) : data.hourly.filter((h) => h.time.startsWith(date));
  }, [data, date, upcoming]);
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
    <div className="lazy-section">
      <SectionIntro
        id="weather-title"
        title="Local weather"
        icon={CloudSun}
        actionsClassName="flex-wrap justify-between sm:flex-nowrap lg:w-[32rem]"
        actions={
          <>
            <PlaceSearch onSelect={(place) => { setSelectedDate(null); onSelectPlace(place); }} custom={custom} near={near} className="w-full sm:min-w-0 sm:flex-1" />
            {/* Unit + refresh wrap together, below the search on the narrowest screens. */}
            <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto">
              <span className="mr-auto text-sm font-medium text-muted-foreground sm:hidden">Temperature</span>
              <SegmentedControl label="Temperature unit" options={TEMP_OPTIONS} value={units} onChange={setUnits} size="md" />
              <Button variant="surface" size="icon" data-tip="Refresh weather" aria-label={isFetching ? "Refreshing weather" : "Refresh weather"} onClick={onRetry} disabled={isFetching}>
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
              className="sky-panel relative isolate flex min-h-[23rem] flex-col overflow-hidden rounded-[var(--radius-panel)] border border-white/10 p-5 text-white sm:p-6 lg:col-span-6"
              style={{ background: `linear-gradient(180deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)` }}
            >
              <Sky kind={desc.kind} part={s.part} sun={s.sun} night={s.moonSky} moon={s.moon.fraction} windKmh={c.windKmh} direction={c.windDir} cover={c.cloudCover} intensity={desc.intensity} peak={s.peak} />
              <p className="relative z-10 flex items-center gap-2 text-xl font-semibold tracking-tight text-white">
                {!precise ? <MapPin className="size-4 shrink-0" aria-hidden="true" /> : <Navigation className="size-4 shrink-0" aria-hidden="true" />}
                <span className="min-w-0 truncate" data-tip={placeLabel}>{placeLabel}</span>
                {!custom && <Chip tone="sky" className="ms-1">Approximate</Chip>}
              </p>
              <div className="relative z-10 mt-1">
                <p className="mb-2 text-xs font-medium text-white/90">
                  {data.stale || isError ? "Last forecast" : "Open-Meteo forecast"} · {formatClock(isoMinutes(c.time))}
                </p>
                <div className="my-5 flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-baseline text-5xl font-medium tracking-tight tabular-nums sm:text-7xl">
                      {t(c.temp)}<span className="text-xl sm:text-3xl">{units.toUpperCase()}</span>
                    </div>
                    <h3 className="mt-2 text-lg font-semibold tracking-tight sm:text-xl">{c.label ?? desc.label}</h3>
                    <p className="text-sm text-white/90">Feels like {t(c.feelsLike)}</p>
                  </div>
                  <WeatherIcon code={c.code} isDay={s.isUp} animated className="size-24 shrink-0 drop-shadow-xl min-[400px]:size-32 sm:size-40" />
                </div>
                {s.today && !data.stale && !isError && (
                  <div className="mt-4 flex items-center gap-3 text-sm font-medium tabular-nums">
                    <span>Low {t(s.today.min)}</span>
                    <div className="relative h-2 flex-1 rounded-full" style={{ background: tempGradient(s.today.min, s.today.max) }}
                      role="img" aria-label={"Current temperature " + t(c.temp) + " on today's forecast scale"}>
                      <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-slate-900 shadow"
                        style={{ left: rangePercent(c.temp, s.today.min, s.today.max) + "%" }} />
                    </div>
                    <span>High {t(s.today.max)}</span>
                  </div>
                )}
                {outlook ? (
                  <p className="mt-5 max-w-sm text-sm text-pretty text-white/90">
                    {outlook}
                  </p>
                ) : null}
                <Nowcast quarters={data.nowcast ?? []} />
              </div>
              <div className="h-5" />
              <LocalClock tz={data.timezone} className="rounded-[var(--radius-tile)] border border-white/20 bg-slate-950/40 relative z-10 mt-auto backdrop-blur-md px-4 py-3" />
            </div>

            <div className="lg:col-span-6">
              <Instruments data={data} t={t} wind={wind} />
            </div>
            <div className="lg:col-span-12">
              <HourlyForecast hours={dayHours} isToday={upcoming && !data.stale && !isError && dayHours[0]?.time.slice(0, 13) === c.time.slice(0, 13)} title={upcoming ? "Next 24 hours" : dayTitle(date ?? undefined)} units={fmt} />
            </div>
          </div>
          <details className="glass mt-4 rounded-[var(--radius-panel)] p-3 sm:px-5">
            <summary className="w-fit cursor-pointer rounded-lg py-2 text-sm font-medium text-primary">
              {data.daily.length ? data.daily.length + "-day forecast · " : ""}Sun &amp; moon
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
              {data.daily.length ? (
                <div className="lg:col-span-7">
                  <DailyForecast days={data.daily} selected={day} onSelect={(index) => setSelectedDate(index === day ? null : data.daily[index].date)} current={s.today && !data.stale ? c.temp : null} units={fmt} />
                </div>
              ) : null}
              <div className="lg:col-span-5">
                <SunMoon s={s} />
              </div>
            </div>
          </details>

          {data.stale || isError ? (
            <p role="status" className="mt-4 inline-flex items-center gap-2 rounded-[var(--radius-tile)] border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Showing the last available forecast from {c.time.slice(0, 10)} at {formatClock(isoMinutes(c.time))} local time. It refreshes automatically.
            </p>
          ) : null}
          <p className="mt-4 px-1 text-xs leading-relaxed text-muted-foreground">
            Weather &amp; air quality by{" "}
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
    </div>
  );
}
