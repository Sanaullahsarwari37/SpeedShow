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
import { describeWeather } from "@/lib/weather";
import { cn, cssVars } from "@/lib/utils";

export interface UnitFormat {
  /** °C → "23°" in the chosen unit. */
  t: (c: number) => string;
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

function chanceLabel(chance: number | null) {
  return chance == null ? "Precipitation chance unavailable" : chance + "% precipitation";
}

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
          <stop offset="0" stopColor="var(--weather-temp)" stopOpacity="0.32" />
          <stop offset="1" stopColor="var(--weather-temp)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath(pts, CH)} fill={`url(#${id}t)`} className="chart-in" />
      <path d={smoothPath(pts)} pathLength={1} fill="none" stroke="var(--weather-temp)" strokeWidth="2.5" strokeLinecap="round" className="draw" />
      {pts.map(([x, y], i) => (
        <g key={hours[i].time}>
          <circle cx={x} cy={y} r="3" fill="var(--weather-temp)" />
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
        if (h.precipProb == null) return <text key={h.time} x={x} y={BASE} textAnchor="middle" fill="currentColor">—</text>;
        const height = Math.max(2, (h.precipProb / 100) * (BASE - TOP));
        return (
          <g key={h.time}>
            <title>{`${h.precipProb}% chance${h.precip > 0 ? `, ${h.precip.toFixed(1)} mm` : ""}`}</title>
            <rect x={x - 11} y={TOP} width="22" height={BASE - TOP} rx="5" fill="currentColor" fillOpacity="0.06" />
            <rect
              x={x - 11}
              y={BASE - height}
              width="22"
              height={height}
              rx="5"
              fill="var(--primary)"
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
              className={h.precipProb >= 30 ? "fill-primary" : "fill-current opacity-70"}
            >
              {h.precipProb}%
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
              <path d="M0 -14 L8 4 L0 -1 L-8 4 Z" className="fill-primary" fillOpacity={0.55 + (h.windKmh / max) * 0.45} />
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
    <Surface as="div" className="min-w-0">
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
                  data-tip={[hourLabel(h.time), describeWeather(h.code).label, units.t(h.temp), chanceLabel(h.precipProb), Math.round(units.windValue(h.windKmh)) + " " + units.windUnit].join(" · ")}>
                  <WeatherIcon code={h.code} isDay={h.isDay} className="size-12 drop-shadow-[0_1px_2px_#173a6866] dark:drop-shadow-sm" />
                </button>
                <span className={cn("text-[0.7rem] tabular-nums", isToday && i === 0 ? "font-semibold text-foreground" : "text-muted-foreground")}>
                  {isToday && i === 0 ? "Now" : hourLabel(h.time)}
                </span>
                {tab !== "precip" ? (
                  <span className="flex h-4 items-center gap-0.5 text-xs text-primary tabular-nums">
                    {h.precipProb != null && h.precipProb > 0 && <><PrecipIcon code={h.code} />{h.precipProb}%</>}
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


const shortDay = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

export function dayTitle(date: string) {
  return fullDay.format(new Date(date + "T12:00Z"));
}

/** Use the place's calendar date without shifting it into the browser's time zone. */
export function DailyForecast({ days, today, selected, onSelect, units }: {
  days: WeatherDay[];
  today?: string;
  selected: string | null;
  onSelect: (date: string | null) => void;
  units: UnitFormat;
}) {
  if (!days.length) return null;
  return (
    <Surface as="div">
      <SurfaceHeader icon={CalendarDays} title={days.length + "-day forecast"} />
      <ul className="flex snap-x snap-proximity gap-1 [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] overflow-x-auto overscroll-x-contain p-2 sm:gap-2 sm:p-3">
        {days.map((d) => {
          const isToday = d.date === today;
          const active = d.date === (selected ?? today);
          const condition = d.label ?? describeWeather(d.code).label;
          const rain = d.precipProb;
          const label = [isToday ? "Today" : dayTitle(d.date), condition, "High " + units.t(d.max),
            "Low " + units.t(d.min), chanceLabel(rain)];
          if (d.gustMax != null && d.gustMax >= 50) {
            label.push("Gusts " + Math.round(units.windValue(d.gustMax)) + " " + units.windUnit);
          }
          return (
            <li key={d.date} className="min-w-[5.25rem] flex-1 snap-start">
              <button type="button" aria-pressed={active} aria-label={label.join(", ")}
                data-tip={label.join(" · ")}
                onClick={() => onSelect(isToday || active ? null : d.date)}
                className={cn("flex h-full w-full flex-col items-center rounded-[var(--radius-tile)] border py-2 text-sm tabular-nums transition-colors",
                  active ? "border-primary/50 bg-accent text-primary" : "border-transparent hover:bg-muted")}>
                <span className="text-xs font-semibold">{isToday ? "Today" : shortDay.format(new Date(d.date + "T12:00Z"))}</span>
                <WeatherIcon code={d.code} className="size-12 drop-shadow-[0_1px_2px_#173a6866] dark:drop-shadow-sm sm:size-14" />
                <span className="flex gap-1.5 font-semibold text-foreground">
                  {units.t(d.max)} <span className="font-normal text-muted-foreground">{units.t(d.min)}</span>
                </span>
                <span className="mt-1 flex h-4 items-center gap-1 text-xs text-primary">
                  {rain != null && rain > 0 && <><PrecipIcon code={d.code} />{rain}%</>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Surface>
  );
}
