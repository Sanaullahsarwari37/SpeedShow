"use client";

import * as React from "react";
import { CalendarDays, Clock3, Droplet, Snowflake, Thermometer, Umbrella, Wind } from "lucide-react";

import { SegmentedControl, type SegmentOption } from "@/components/ui/segmented";
import { Surface, SurfaceHeader } from "@/components/ui/surface";
import { WeatherIcon } from "@/components/weather/weather-icon";
import { useSvgId } from "@/hooks/use-ui";
import { formatClock, isoMinutes, windDirection } from "@/lib/format";
import { areaPath, smoothPath, type Point } from "@/lib/svg";
import type { WeatherDay, WeatherHour } from "@/lib/types";
import { describeWeather, tempGradient } from "@/lib/weather";
import { cn, cssVars } from "@/lib/utils";

export interface UnitFormat {
  /** °C → "23°" in the chosen unit. */
  t: (c: number) => string;
  tempUnit: string;
  /** km/h → number in the chosen unit. */
  windValue: (kmh: number) => number;
  windUnit: string;
}

/* ------------------------------------------------------------------ */
/* Hourly chart with Temperature / Precipitation / Wind tabs           */
/* ------------------------------------------------------------------ */

type Tab = "temp" | "precip" | "wind";
const TABS: SegmentOption<Tab>[] = [
  { value: "temp", label: "Temperature", icon: Thermometer, hideLabel: "mobile" },
  { value: "precip", label: "Precipitation", icon: Umbrella, hideLabel: "mobile" },
  { value: "wind", label: "Wind", icon: Wind, hideLabel: "mobile" },
];

function PrecipIcon({ code }: { code: number }) {
  const Icon = describeWeather(code).kind === "snow" ? Snowflake : Droplet;
  return <Icon className="size-3" aria-hidden="true" />;
}

const COL = 64; // px per hour
const CH = 112; // chart height
const TOP = 26; // room for value labels
const BASE = CH - 6;

const hourLabel = (iso: string) => formatClock(isoMinutes(iso), { minute: undefined });

function TempChart({ hours, t, id }: { hours: WeatherHour[]; t: UnitFormat["t"]; id: string }) {
  const lo = Math.min(...hours.map((h) => h.temp));
  const span = Math.max(2, Math.max(...hours.map((h) => h.temp)) - lo);
  const pts: Point[] = hours.map((h, i) => [i * COL + COL / 2, TOP + (1 - (h.temp - lo) / span) * (BASE - TOP - 18)] as const);
  return (
    <>
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f59e0b" stopOpacity="0.32" />
          <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath(pts, CH)} fill={`url(#${id}t)`} className="chart-in" />
      <path d={smoothPath(pts)} pathLength={1} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" className="draw" />
      {pts.map(([x, y], i) => (
        <g key={hours[i].time}>
          <circle cx={x} cy={y} r="3" fill="#f59e0b" />
          <text x={x} y={y - 9} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
            {t(hours[i].temp)}
          </text>
        </g>
      ))}
    </>
  );
}

function PrecipChart({ hours }: { hours: WeatherHour[] }) {
  return (
    <>
      {hours.map((h, i) => {
        const x = i * COL + COL / 2;
        const height = Math.max(2, (h.precipProb / 100) * (BASE - TOP));
        return (
          <g key={h.time}>
            <title>{`${Math.round(h.precipProb)}% chance${h.precip > 0 ? `, ${h.precip.toFixed(1)} mm` : ""}`}</title>
            <rect x={x - 11} y={TOP} width="22" height={BASE - TOP} rx="5" fill="currentColor" fillOpacity="0.06" />
            <rect
              x={x - 11}
              y={BASE - height}
              width="22"
              height={height}
              rx="5"
              fill="#3b82f6"
              fillOpacity={0.3 + (h.precipProb / 100) * 0.65}
              className="grow-y"
              style={cssVars({ "--d": `${i * 18}ms` })}
            />
            <text
              x={x}
              y={TOP - 8}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="600"
              className={h.precipProb >= 30 ? "fill-sky-700 dark:fill-sky-200" : "fill-current opacity-70"}
            >
              {Math.round(h.precipProb)}%
            </text>
          </g>
        );
      })}
    </>
  );
}

function WindChart({ hours, windValue }: { hours: WeatherHour[]; windValue: UnitFormat["windValue"] }) {
  const max = Math.max(10, ...hours.map((h) => h.windKmh));
  return (
    <>
      {hours.map((h, i) => {
        const x = i * COL + COL / 2;
        const k = 0.75 + (h.windKmh / max) * 0.65;
        return (
          <g key={h.time}>
            <title>{`${Math.round(windValue(h.windKmh))}, from ${windDirection(h.windDir)}`}</title>
            <text x={x} y={TOP - 8} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              {Math.round(windValue(h.windKmh))}
            </text>
            {/* Arrow points where the wind blows to (meteorological direction + 180°). */}
            <g transform={`translate(${x} ${(TOP + BASE) / 2}) rotate(${h.windDir + 180}) scale(${k})`}>
              <path d="M0 -14 L8 4 L0 -1 L-8 4 Z" className="fill-cyan-600 dark:fill-cyan-200" fillOpacity={0.55 + (h.windKmh / max) * 0.45} />
            </g>
          </g>
        );
      })}
    </>
  );
}

export function HourlyForecast({ hours, title, isToday, units }: { hours: WeatherHour[]; title: string; isToday: boolean; units: UnitFormat }) {
  const [tab, setTab] = React.useState<Tab>("temp");
  const id = useSvgId("hf");
  const scroller = React.useRef<HTMLDivElement>(null);
  const tabsId = React.useId();
  const width = hours.length * COL;

  // A new day starts at its first hour.
  React.useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.current?.scrollTo({ left: 0, behavior: reduce ? "auto" : "smooth" });
  }, [hours[0]?.time]);

  if (hours.length < 2) return null;
  const legend = tab === "precip" ? "Precipitation chance" : tab === "wind" ? `Wind speed, ${units.windUnit}` : undefined;

  return (
    <Surface as="div" className="h-full">
      <SurfaceHeader
        icon={Clock3}
        title={title}
        description={legend}
        actions={
          <SegmentedControl
            kind="tabs"
            label="Hourly forecast view"
            options={TABS}
            value={tab}
            onChange={setTab}
            idFor={(v) => `${tabsId}-${v}`}
            panelId={`${tabsId}-panel`}
            className="me-1"
          />
        }
      />

      <div
        ref={scroller}
        id={`${tabsId}-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-${tab}`}
        tabIndex={0}
        className="no-scrollbar snap-x snap-proximity overflow-x-auto overscroll-x-contain px-4 motion-safe:scroll-smooth pt-6 pb-3 scroll-px-4 [mask-image:linear-gradient(to_right,transparent,#000_16px,#000_calc(100%-16px),transparent)] sm:px-5"
      >
        <div style={{ width }} className="relative">
          {isToday ? <div aria-hidden="true" className="absolute inset-y-0 left-0 rounded-xl bg-foreground/[0.06]" style={{ width: COL }} /> : null}
          <svg
            key={`${tab}-${hours[0]?.time}`}
            width={width}
            height={CH}
            viewBox={`0 0 ${width} ${CH}`}
            className="chart-in relative block overflow-visible"
            role="img"
            aria-label={`${title}: hourly ${TABS.find((x) => x.value === tab)?.label.toLowerCase()}`}
          >
            {tab === "temp" ? <TempChart hours={hours} t={units.t} id={id} /> : tab === "precip" ? <PrecipChart hours={hours} /> : <WindChart hours={hours} windValue={units.windValue} />}
          </svg>
          <ol className="relative flex">
            {hours.map((h, i) => (
              <li key={h.time} className="flex shrink-0 snap-start flex-col items-center gap-1 pt-1.5 pb-1" style={{ width: COL }}>
                <button type="button" data-tip-toggle="" className="rounded-xl hover:bg-accent focus-visible:bg-accent"
                  aria-label={hourLabel(h.time) + " " + describeWeather(h.code).label}
                  data-tip={[hourLabel(h.time), describeWeather(h.code).label, units.t(h.temp), h.precipProb + "% precipitation", Math.round(units.windValue(h.windKmh)) + " " + units.windUnit].join(" · ")}>
                  <WeatherIcon code={h.code} isDay={h.isDay} className="size-12 drop-shadow-sm" />
                </button>
                <span className={cn("text-[0.7rem] tabular-nums", isToday && i === 0 ? "font-semibold text-foreground" : "text-muted-foreground")}>
                  {isToday && i === 0 ? "Now" : hourLabel(h.time)}
                </span>
                {tab !== "precip" ? (
                  <span className={cn("flex h-3.5 items-center gap-0.5 text-[0.68rem] tabular-nums", h.precipProb >= 20 ? "text-sky-600 dark:text-sky-300" : "text-transparent")}>
                    <PrecipIcon code={h.code} />
                    {Math.round(h.precipProb)}%
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Surface>
  );
}

/* ------------------------------------------------------------------ */
/* 10-day list (each row selects that day for the hourly chart)        */
/* ------------------------------------------------------------------ */

function dayName(iso: string, isToday: boolean) {
  if (isToday) return "Today";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function DailyForecast({
  days,
  selected,
  onSelect,
  current,
  units,
}: {
  days: WeatherDay[];
  selected: number;
  onSelect: (i: number) => void;
  /** Current temperature, marked on today's range bar. */
  current: number | null;
  units: UnitFormat;
}) {
  const lo = Math.min(...days.map((d) => d.min));
  const span = Math.max(1, Math.max(...days.map((d) => d.max)) - lo);
  const pos = (v: number) => ((v - lo) / span) * 100;

  return (
    <Surface as="div" className="h-full">
      <SurfaceHeader icon={CalendarDays} title={`${days.length}-day forecast`} description="Select a day to see it hour by hour" />
      <ul className="space-y-0.5 p-2 sm:p-3">
        {days.map((d, i) => (
          <li key={d.date}>
            <button
              type="button"
              aria-pressed={selected === i}
              aria-label={`${dayName(d.date, i === 0 && current != null)}${", " + (d.label ?? describeWeather(d.code).label)}: low ${units.t(d.min)}, high ${units.t(d.max)}, ${Math.round(d.precipProb)}% chance of precipitation${d.gustMax != null && d.gustMax >= 50 ? `, gusts up to ${Math.round(units.windValue(d.gustMax))} ${units.windUnit}` : ""}. Show hourly forecast.`}
              data-tip={describeWeather(d.code).label}
              onClick={() => onSelect(i)}
              className={cn(
                "grid w-full grid-cols-[3rem_2rem_2.75rem_2.1rem_1fr_2.1rem] min-h-11 items-center gap-2 rounded-xl px-2 py-2 text-start text-sm transition-colors sm:gap-2.5",
                selected === i ? "bg-foreground/[0.06] ring-1 ring-border" : "hover:bg-foreground/[0.03]",
              )}
            >
              <span className="font-medium">{dayName(d.date, i === 0 && current != null)}</span>
              <WeatherIcon code={d.code} className="-m-1 size-10 drop-shadow-[0_1px_1.5px_rgba(15,23,42,0.28)]" />
              <span className={cn("flex items-center gap-0.5 text-[0.7rem] tabular-nums", d.precipProb >= 20 ? "text-sky-600 dark:text-sky-200" : "text-transparent")}>
                <PrecipIcon code={d.code} />
                {Math.round(d.precipProb)}%
              </span>
              <span className="text-end text-muted-foreground tabular-nums">{units.t(d.min)}</span>
              <span className="relative h-1.5 rounded-full bg-foreground/[0.08]" aria-hidden="true">
                <span
                  className="grow-x absolute inset-y-0 rounded-full"
                  style={cssVars({ left: `${pos(d.min)}%`, width: `${Math.max(6, pos(d.max) - pos(d.min))}%`, background: tempGradient(d.min, d.max), "--d": `${i * 40}ms` })}
                />
                {i === 0 && current != null ? (
                  <span
                    className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-900 bg-white"
                    style={{ left: `${Math.min(100, Math.max(0, pos(current)))}%` }}
                  />
                ) : null}
              </span>
              <span className="font-semibold tabular-nums">{units.t(d.max)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
