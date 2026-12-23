import type { ReactNode } from "react";
import { Waves, Wind } from "lucide-react";

import { Hint } from "@/components/ui/tooltip";
import { Surface } from "@/components/ui/surface";
import { MeteoIcon } from "@/components/weather/weather-icon";
import { windDirection } from "@/lib/format";
import type { WeatherData } from "@/lib/types";
import { AQI_BANDS, UV_BANDS, bandIndex, visibilityLabel, type Band } from "@/lib/weather";

const NOTES: Record<string, string> = {
  Wind: "The compass points toward the direction the wind comes from. Gusts are short bursts of stronger wind.",
  Humidity: "Relative humidity shows how close the air is to saturation at this temperature.",
  "UV index": "The marker shows the current ultraviolet exposure category, from low to extreme.",
  "Air quality · US AQI": "The marker shows the air quality category. Lower readings indicate cleaner air.",
};

function Instrument({ title, graphic, children, note }: { title: string; graphic: ReactNode; children: ReactNode; note?: string }) {
  return (
    <div className="inset-glass flex min-w-0 flex-col justify-center p-2 min-[380px]:p-3 sm:p-3">
      <dt className="flex items-center text-xs font-medium text-muted-foreground">{title}<Hint label={title} text={NOTES[title]} /></dt>
      <dd className="mt-1 flex flex-wrap max-[379px]:flex-col max-[379px]:items-start max-[379px]:[&>svg]:self-center max-[379px]:[&>span.relative]:self-center items-center justify-between gap-1 text-base min-[380px]:text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
        {children}
        {graphic}
      </dd>
      {note && <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

function Compass({ from, calm }: { from: number; calm: boolean }) {
  return (
    <svg viewBox="0 0 76 76" aria-hidden="true" className="size-10 min-[380px]:size-12 text-primary sm:size-14">
      <circle cx="38" cy="38" r="36" stroke="var(--border)" fill="var(--muted)" />
      {Array.from({ length: 32 }, (_, i) => i % 8 !== 0 && (
        <path key={i} d={i % 4 ? "M38 6v3" : "M38 6v6"} transform={`rotate(${i * 11.25} 38 38)`} stroke="currentColor" opacity=".55" />
      ))}
      {["N", "E", "S", "W"].map((letter, i) => (
        <text key={letter} x={[38, 66, 38, 10][i]} y={[11, 38, 66, 38][i]} textAnchor="middle" dominantBaseline="central" fontSize="10" fill="currentColor">{letter}</text>
      ))}
      {!calm && (
        <g transform={`rotate(${from} 38 38)`}>
          <path d="M38 16 44 38 38 35 32 38Z" fill="currentColor" />
          <path d="M38 60 44 38 38 41 32 38Z" fill="currentColor" opacity=".35" />
        </g>
      )}
      <circle cx="38" cy="38" r="3" fill="currentColor" />
    </svg>
  );
}

function Humidity({ value }: { value: number }) {
  return (
    <span className="relative grid size-10 min-[380px]:size-12 place-items-center sm:size-14" aria-hidden="true">
      <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 64 64" fill="none" strokeWidth="5">
        <circle cx="32" cy="32" r="27" stroke="var(--border)" />
        {value > 0 && <circle cx="32" cy="32" r="27" stroke="var(--m-download-from)" pathLength="100" strokeDasharray={value + " 100"} strokeLinecap="round" />}
      </svg>
      <Waves className="size-5 text-primary sm:size-8" strokeWidth={2.25} />
    </span>
  );
}

/** Each segment represents one category. The marker and text always use the same category. */
function IndexMeter({ title, icon, value, bands }: { title: string; icon: string; value: number | null; bands: readonly Band[] }) {
  const level = value == null ? null : bandIndex(value, bands);
  return (
    <Instrument title={title} graphic={icon === "wind" ? <Wind aria-hidden="true" className="m-1.5 size-6 text-primary" /> : <MeteoIcon name={icon} className="size-9" />}>
      <span>{value == null ? "—" : Math.round(value)}</span>
      <span className="order-last block w-full">
        <span className="relative my-1 flex gap-0.5" aria-hidden="true">
          {bands.map((band, i) => (
            <span key={band.label} className="relative h-1.5 flex-1 rounded-full" style={{ backgroundColor: level == null ? "var(--border)" : band.color }}>
              {i === level && <span className="absolute top-1/2 left-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-foreground bg-surface" />}
            </span>
          ))}
        </span>
        <span className="block pt-1 text-xs font-normal tracking-normal text-muted-foreground">{level == null ? "Unavailable" : bands[level].label}</span>
      </span>
    </Instrument>
  );
}

export function Instruments({ data, t, wind }: { data: WeatherData; t: (c: number) => string; wind: (k: number) => string }) {
  const c = data.current;
  const calm = c.windKmh < 0.5;
  const next = data.hourly.slice(0, 12);
  const extra = [
    ["Cloud cover", c.cloudCover + "%"],
    ["Visibility", c.visibilityM == null ? "—" : visibilityLabel(c.visibilityM)],
    ["Sea-level pressure", Math.round(c.pressure) + " hPa"],
    ["Precipitation · next 12 h", next.length === 12 ? next.reduce((total, h) => total + h.precip, 0).toFixed(1) + " mm" : "—"],
  ];
  return (
    <Surface as="div" className="flex h-full flex-col">
      <dl className="grid flex-1 grid-cols-2 gap-2 p-2 sm:gap-2 sm:p-3">
        <Instrument title="Wind" graphic={<Compass from={c.windDir} calm={calm} />}
          note={calm ? "Calm" : "From " + windDirection(c.windDir) + (c.gustKmh != null ? " · gusts " + wind(c.gustKmh) : "")}>
          {wind(c.windKmh)}
        </Instrument>
        <Instrument title="Humidity" graphic={<Humidity value={c.humidity} />} note={c.dewPoint == null ? undefined : "Dew point " + t(c.dewPoint)}>
          {c.humidity}%
        </Instrument>
        <IndexMeter title="UV index" value={c.uv} icon="uv-index" bands={UV_BANDS} />
        <IndexMeter title="Air quality · US AQI" value={data.air?.usAqi ?? null} icon="wind" bands={AQI_BANDS} />
      </dl>
      <details className="border-t border-border px-4 sm:px-5">
        <summary className="control-glass my-2 w-fit cursor-pointer rounded-control px-3 py-2 text-xs font-medium text-primary">More conditions</summary>
        <dl className="grid grid-cols-2 gap-4 pb-4 text-sm sm:grid-cols-4">
          {extra.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
        </dl>
      </details>
    </Surface>
  );
}
