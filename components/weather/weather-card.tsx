"use client";

import * as React from "react";
import { CloudSun, CloudOff, MapPin, Navigation, RefreshCw, Search } from "lucide-react";

import { LocalClock } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/primitives";
import { SegmentedControl, type SegmentOption } from "@/components/ui/segmented";
import { Instruments } from "@/components/weather/instruments";
import { dayTitle, DailyForecast, HourlyForecast, type UnitFormat } from "@/components/weather/forecast";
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
      windValue: (k: number) => (units === "c" ? k : kmhToMph(k)),
      windUnit: units === "c" ? "km/h" : "mph",
    }),
    [units],
  );
  const { t } = fmt;
  const wind = React.useCallback((k: number) => `${Math.round(fmt.windValue(k))} ${fmt.windUnit}`, [fmt]);

  // Day picked in the 10-day list drives the hourly chart; a new place starts on today.
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const date = data?.daily.some((d) => d.date === selectedDate) ? selectedDate : null;
  const dayHours = date ? data?.hourly.filter((h) => h.time.startsWith(date)) : data?.hourly.slice(0, 24);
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
  // The sky already draws the sun or the actual lunar phase on a clear day or night.
  const useSkyBody = desc?.kind === "clear" && s && (s.isUp ? s.sun != null : s.moonSky != null);

  return (
    <div className="lazy-section">
      <div className="mb-4 grid grid-cols-[1fr_auto] items-center gap-3 sm:mb-5 md:grid-cols-[1fr_minmax(18rem,26rem)_auto]">
        <h2 id="weather-title" className="flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          <CloudSun className="size-6 text-primary sm:size-7" aria-hidden="true" />
          Weather
        </h2>
        <PlaceSearch onSelect={(place) => { setSelectedDate(null); onSelectPlace(place); }} custom={custom} near={near}
          className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto" />
        <SegmentedControl label="Temperature unit" options={TEMP_OPTIONS} value={units} onChange={setUnits} size="md" />
      </div>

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
              <Sky kind={desc.kind} part={s.part} sun={desc.kind === "partly" ? null : s.sun} night={desc.kind === "partly" ? null : s.moonSky} moon={s.moon.fraction} windKmh={c.windKmh} direction={c.windDir} cover={c.cloudCover} intensity={desc.intensity} peak={s.peak} />
              <p className="relative z-10 flex items-center gap-2 text-xl font-semibold tracking-tight text-white">
                {!precise ? <MapPin className="size-4 shrink-0" aria-hidden="true" /> : <Navigation className="size-4 shrink-0" aria-hidden="true" />}
                <span className="min-w-0 truncate" data-tip={placeLabel}>{placeLabel}</span>
                {!custom && <Chip tone="sky" className="ms-1">Approximate</Chip>}
              </p>
              <div className="relative z-10 mt-1">
                <LocalClock tz={data.timezone} />
                <div className="my-5 flex min-h-24 items-center min-[400px]:min-h-32 sm:min-h-40 justify-between gap-2">
                  <div>
                    <div className="flex items-baseline text-5xl font-medium tracking-tight tabular-nums sm:text-7xl">
                      {t(c.temp)}<span className="text-xl sm:text-3xl">{units.toUpperCase()}</span>
                    </div>
                    <h3 className="mt-2 text-lg font-semibold tracking-tight sm:text-xl">{c.label ?? desc.label}</h3>
                    <p className="text-sm text-white/90">Feels like {t(c.feelsLike)}</p>
                  </div>
                  {!useSkyBody && <WeatherIcon code={c.code} isDay={s.isUp} animated className="size-24 shrink-0 drop-shadow-xl min-[400px]:size-32 sm:size-40" />}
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
              <div className="relative z-10 mt-auto flex flex-wrap items-center justify-between gap-2 pt-5 text-xs font-medium text-white/95">
                <span>{s.next}</span>
                <span>{data.stale || isError ? "Last forecast" : "Forecast"} · {formatClock(isoMinutes(c.time))}</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <Instruments data={data} t={t} wind={wind} />
            </div>
            <div className="min-w-0 space-y-3 lg:col-span-12">
              <DailyForecast days={data.daily} today={s.today?.date} selected={date} onSelect={setSelectedDate} units={fmt} />
              {dayHours && dayHours.length >= 2 ? (
                <HourlyForecast hours={dayHours} isToday={!date && !data.stale && !isError && dayHours[0].time.slice(0, 13) === c.time.slice(0, 13)}
                  title={date ? dayTitle(date) : "Next 24 hours"} units={fmt} />
              ) : <p role="status" className="p-3 text-sm text-muted-foreground">Hourly forecast unavailable for this day.</p>}
            </div>
          </div>
          <details className="mt-3">
            <summary className="w-fit cursor-pointer rounded-lg px-1 py-2 text-sm font-medium text-primary">Sun &amp; moon</summary>
            <SunMoon s={s} />
          </details>

          {data.stale || isError ? (
            <p role="status" className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-[var(--radius-tile)] border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
              Forecast from {c.time.slice(0, 10)} at {formatClock(isoMinutes(c.time))} local time.
              <button type="button" className="min-h-8 shrink-0 underline" onClick={onRetry} disabled={isFetching}>
                {isFetching ? "Checking…" : "Retry"}
              </button>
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
