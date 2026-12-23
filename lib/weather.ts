import type { AirQuality, WeatherData, WeatherDay, WeatherHour, WeatherQuarter } from "@/lib/types";

/* ------------------------------------------------------------------ */
/* WMO codes                                                           */
/* ------------------------------------------------------------------ */

export type WeatherKind = "clear" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "snow" | "storm";

const WMO: Record<number, [string, WeatherKind, string]> = {
  0: ["Clear sky", "clear", "clear-{time}"],
  1: ["Mainly clear", "clear", "clear-{time}"],
  2: ["Partly cloudy", "partly", "partly-cloudy-{time}"],
  3: ["Overcast", "cloud", "overcast-{time}"],
  45: ["Fog", "fog", "fog-{time}"],
  48: ["Freezing fog", "fog", "fog"],
  51: ["Light drizzle", "drizzle", "partly-cloudy-{time}-drizzle"],
  53: ["Drizzle", "drizzle", "drizzle"],
  55: ["Heavy drizzle", "drizzle", "drizzle"],
  56: ["Freezing drizzle", "drizzle", "sleet"],
  57: ["Freezing drizzle", "drizzle", "sleet"],
  61: ["Light rain", "rain", "rain"],
  63: ["Rain", "rain", "rain"],
  65: ["Heavy rain", "rain", "rain"],
  66: ["Freezing rain", "rain", "sleet"],
  67: ["Freezing rain", "rain", "sleet"],
  71: ["Light snow", "snow", "snow"],
  73: ["Snow", "snow", "snow"],
  75: ["Heavy snow", "snow", "snow"],
  77: ["Snow grains", "snow", "snow"],
  80: ["Light showers", "rain", "partly-cloudy-{time}-rain"],
  81: ["Showers", "rain", "partly-cloudy-{time}-rain"],
  82: ["Violent showers", "rain", "rain"],
  85: ["Snow showers", "snow", "partly-cloudy-{time}-snow"],
  86: ["Heavy snow showers", "snow", "snow"],
  95: ["Thunderstorm", "storm", "thunderstorms-{time}-rain"],
  96: ["Thunderstorm with hail", "storm", "hail"],
  99: ["Thunderstorm with hail", "storm", "hail"],
};

/** The code identifies the expected condition. Probability alone cannot tell rain from snow. */
export function precipitationType(code: number) {
  const kind = WMO[code]?.[1];
  if (code === 96 || code === 99) return "Hail";
  if (code === 56 || code === 57 || code === 66 || code === 67) return "Freezing";
  if (kind === "snow") return "Snow";
  if (kind === "drizzle") return "Drizzle";
  if (kind === "rain") return "Rain";
  if (kind === "storm") return "Storm";
  return null;
}

/** Precipitation strength 0..1 per WMO code (drives how dense rain or snow looks). */
const INTENSITY: Record<number, number> = {
  51: 0.3, 53: 0.55, 55: 0.8, 56: 0.4, 57: 0.7,
  61: 0.35, 63: 0.65, 65: 1, 66: 0.45, 67: 0.8,
  71: 0.35, 73: 0.65, 75: 1, 77: 0.3,
  80: 0.45, 81: 0.75, 82: 1, 85: 0.5, 86: 0.9,
  95: 0.8, 96: 0.9, 99: 1,
};

export function iconName(code: number, isDay = true) {
  return WMO[code]?.[2].replace("{time}", isDay ? "day" : "night") ?? "not-available";
}

export function describeWeather(code: number): { label: string; kind: WeatherKind; intensity: number } {
  const [label, kind] = WMO[code] ?? ["Unknown", "cloud", "not-available"];
  return { label, kind, intensity: INTENSITY[code] ?? 0 };
}

/* ------------------------------------------------------------------ */
/* Readable scales                                                     */
/* ------------------------------------------------------------------ */

export interface Band {
  max: number;
  label: string;
  color: string;
}

export const UV_BANDS: readonly Band[] = [
  { max: 2, label: "Low", color: "#22a65a" },
  { max: 5, label: "Moderate", color: "#facc15" },
  { max: 7, label: "High", color: "#f97316" },
  { max: 10, label: "Very high", color: "#e53838" },
  { max: Infinity, label: "Extreme", color: "#9333ea" },
];

export const AQI_BANDS: readonly Band[] = [
  { max: 50, label: "Good", color: "#16b364" },
  { max: 100, label: "Moderate", color: "#facc15" },
  { max: 150, label: "Unhealthy for sensitive groups", color: "#ff8625" },
  { max: 200, label: "Unhealthy", color: "#e53838" },
  { max: 300, label: "Very unhealthy", color: "#8f3f97" },
  { max: Infinity, label: "Hazardous", color: "#7e0023" },
];

export function bandIndex(value: number, bands: readonly Band[]) {
  const displayed = Math.round(value);
  return bands.findIndex((band) => displayed <= band.max);
}

/** Temperature (°C) → colour on a fixed scale, so a bar shows how cold or warm a day really is. */
const TEMP_SCALE: [number, string][] = [
  [-20, "#a5b4fc"],
  [-5, "#60a5fa"],
  [5, "#38bdf8"],
  [12, "#34d399"],
  [20, "#facc15"],
  [28, "#fb923c"],
  [36, "#ef4444"],
];
export function tempColor(c: number): string {
  const i = TEMP_SCALE.findIndex(([t]) => c <= t);
  return TEMP_SCALE[i === -1 ? TEMP_SCALE.length - 1 : Math.max(0, i)][1];
}
export function rangePercent(value: number, min: number, max: number) {
  if (max <= min) return 50;
  return Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
}

/** CSS gradient for a min → max temperature bar, passing through each scale colour in between. */
export function tempGradient(min: number, max: number): string {
  const stops = [min, ...TEMP_SCALE.map(([t]) => t).filter((t) => t > min && t < max), max];
  const span = Math.max(0.1, max - min);
  return `linear-gradient(90deg, ${stops.map((t) => `${tempColor(t)} ${(((t - min) / span) * 100).toFixed(0)}%`).join(", ")})`;
}

export const visibilityLabel = (m: number) => (m >= 10000 ? `${Math.round(m / 1000)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

/* ------------------------------------------------------------------ */
/* Plain-language outlook                                              */
/* ------------------------------------------------------------------ */

/**
 * One-line "what's next" summary from the coming hours, e.g.
 * "Rain likely from 3 PM" or "No rain expected in the next 12 hours".
 * `clock` formats a local ISO time (hour only unless `withMinutes`).
 */
export function precipOutlook(hours: WeatherHour[], clock: (iso: string, withMinutes?: boolean) => string, nowcast: WeatherQuarter[] = []): string {
  // Next 2 hours: 15-minute data is sharper than hourly chances.
  if (nowcast.length) {
    const wet = (q: WeatherQuarter) => q.precip > 0;
    const what = (q: WeatherQuarter) => {
      const type = precipitationType(q.code);
      return type === "Freezing" ? "Freezing precipitation" : type ?? "Precipitation";
    };
    if (wet(nowcast[0])) {
      const initial = what(nowcast[0]);
      const index = nowcast.findIndex((q) => !wet(q) || what(q) !== initial);
      const change = nowcast[index];
      if (change && wet(change)) return initial + " changing to " + what(change).toLowerCase() + " around " + clock(nowcast[index - 1].time, true);
      return change ? `${initial} stopping around ${clock(nowcast[index - 1].time, true)}` : `${initial} expected through ${clock(nowcast.at(-1)!.time, true)}`;
    }
    const start = nowcast.findIndex(wet);
    if (start > 0) return `${what(nowcast[start])} starting around ${clock(nowcast[start - 1].time, true)}`;
  }
  const next = hours.slice(0, 12);
  if (!next.length) return "";
  const wetNow = (next[0].precip ?? 0) > 0.05 || ((next[0].precipProb ?? 0) >= 60 && describeWeather(next[0].code).intensity > 0);
  const type = (h: WeatherHour) => precipitationType(h.code)?.replace("Freezing", "Freezing precipitation") ?? "Precipitation";
  if (wetNow) {
    const stop = next.findIndex((h) => h.precipProb != null && h.precipProb < 30 && h.precip != null && h.precip < 0.05);
    const what = type(next[0]);
    return stop > 0 ? `${what} easing around ${clock(next[stop].time)}` : `${what} continuing for the next few hours`;
  }
  const start = next.findIndex((h) => (h.precipProb ?? 0) >= 50 || (h.precip ?? 0) >= 0.1);
  if (start >= 0) return `${type(next[start])} possible ${start === 0 ? "this hour" : "around " + clock(next[start].time)}`;
  const maybe = next.findIndex((h) => (h.precipProb ?? 0) >= 25);
  if (maybe >= 0) return `Slight chance of ${type(next[maybe]).toLowerCase()} ${maybe === 0 ? "this hour" : "around " + clock(next[maybe].time)}`;
  return next.length === 12 && next.every((h) => h.precipProb != null) ? "Low chance of precipitation over the next 12 hours" : "";
}

/* ------------------------------------------------------------------ */
/* Sky                                                                 */
/* ------------------------------------------------------------------ */

export type DayPart = "night" | "dawn" | "day" | "dusk";

/** Which part of the day it is from live local minutes and today's sun times. */
export function dayPart(now: number, rise: number | null, set: number | null, fallbackIsDay: boolean): DayPart {
  if (rise == null || set == null || set <= rise) return fallbackIsDay ? "day" : "night";
  const TWILIGHT = 40;
  if (Math.abs(now - rise) <= TWILIGHT) return "dawn";
  if (Math.abs(now - set) <= TWILIGHT) return "dusk";
  return now > rise && now < set ? "day" : "night";
}

/** Sky gradient [top, middle, horizon] for a condition and the real part of the day. */
/**
 * Sky colours as [zenith, middle, horizon], drawn top to bottom like a real sky:
 * clear air is deepest blue overhead and pale near the horizon (more air to scatter through);
 * twilight puts a warm band on the horizon under a deep-blue zenith; cloud flattens it all to grey.
 */
export function skyColors(kind: WeatherKind, part: DayPart): [string, string, string] {
  const wet = kind === "rain" || kind === "drizzle";
  const grey = wet || kind === "cloud" || kind === "fog" || kind === "snow";
  if (kind === "storm") return part === "night" ? ["#05060c", "#10131d", "#1e2230"] : ["#1b1f2b", "#2c3240", "#4a5060"];
  if (part === "night") {
    if (grey) return ["#090b13", "#141824", "#252b3a"];
    return ["#02040f", "#081030", "#1b2652"];
  }
  if (part === "dawn" || part === "dusk") {
    if (grey) return ["#353b4b", "#5b5f70", "#8e8388"];
    return part === "dawn" ? ["#16285e", "#6b6aa8", "#f4b386"] : ["#141a45", "#6e4a86", "#f28a5b"];
  }
  if (wet) return ["#414b5c", "#5a6577", "#7d8796"];
  if (kind === "snow") return ["#6e7b8f", "#919daf", "#c3cbd6"];
  if (kind === "fog") return ["#8d96a2", "#a8b0ba", "#c7ccd3"];
  if (kind === "cloud") return ["#5c687b", "#7c889b", "#a6afbd"];
  if (kind === "partly") return ["#1f5cb4", "#4a8bd4", "#a9cbea"];
  return ["#164fae", "#3b80d6", "#a5cdf0"];
}

/* ------------------------------------------------------------------ */
/* Open-Meteo                                                          */
/* ------------------------------------------------------------------ */

type Json = Record<string, unknown>;
const n = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const nOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const s = (v: unknown): string => (typeof v === "string" ? v : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Round to `d` decimals: keeps the JSON payload small (nobody needs 7.0999999 °C). */
const rd = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
/** Seconds → hours (1 decimal), or null. */
const hours = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? rd(v / 3600) : null);

/** Validate a lat/lon query param, rounded to ~1 km (better cache hits, more privacy). */
export function parseCoordinate(value: string | null, min: number, max: number): number | null {
  if (value === null || value.trim() === "") return null;
  const x = Number(value);
  if (!Number.isFinite(x) || x < min || x > max) return null;
  return Math.round(x * 100) / 100;
}

const withKey = (base: string, commercial: string, apiKey?: string) => (apiKey ? commercial : base);

export const FORECAST_DAYS = 10;

export function buildForecastUrl(lat: number, lon: number, apiKey?: string): string {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current:
      // Current values come from the 15-minute model step, not the top of the hour.
      "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m,uv_index,visibility",
    hourly:
      "temperature_2m,precipitation_probability,precipitation,weather_code,is_day,wind_speed_10m,wind_direction_10m,relative_humidity_2m",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset,wind_speed_10m_max,wind_direction_10m_dominant,wind_gusts_10m_max,sunshine_duration,precipitation_hours",
    minutely_15: "precipitation,weather_code",
    forecast_minutely_15: "12",
    timezone: "auto",
    forecast_days: String(FORECAST_DAYS),
  });
  if (apiKey) params.set("apikey", apiKey);
  return `${withKey("https://api.open-meteo.com", "https://customer-api.open-meteo.com", apiKey)}/v1/forecast?${params}`;
}

export function buildAirUrl(lat: number, lon: number, apiKey?: string): string {
  const params = new URLSearchParams({ latitude: String(lat), longitude: String(lon), current: "us_aqi,pm2_5,pm10", timezone: "auto" });
  if (apiKey) params.set("apikey", apiKey);
  return `${withKey("https://air-quality-api.open-meteo.com", "https://customer-air-quality-api.open-meteo.com", apiKey)}/v1/air-quality?${params}`;
}

export function parseAir(raw: unknown): AirQuality | null {
  const c = (raw as Json | null)?.current as Json | undefined;
  const aqi = nOrNull(c?.us_aqi);
  return c && aqi !== null && aqi >= 0 ? { usAqi: aqi, pm25: nOrNull(c.pm2_5), pm10: nOrNull(c.pm10) } : null;
}

function reading(value: unknown, max = Infinity): number | null {
  const v = nOrNull(value);
  return v !== null && v >= 0 && v <= max ? v : null;
}

function validTime(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const ms = Date.parse(value + "Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 16) === value;
}

function probability(value: unknown): number | null {
  const p = nOrNull(value);
  return p !== null && p >= 0 && p <= 100 ? Math.round(p) : null;
}

/** Raw Open-Meteo forecast → compact typed payload. */
export function normalizeWeather(raw: unknown, lat: number, lon: number, air: AirQuality | null = null): WeatherData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Json;
  const c = r.current as Json | undefined;
  if (!c || !validTime(c.time) || !s(r.timezone)) return null;
  const offset = nOrNull(r.utc_offset_seconds) ?? (r.timezone === "UTC" ? 0 : null);
  if (offset == null || Math.abs(offset) > 14 * 3600 || !Number.isInteger(offset)) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: s(r.timezone) });
  } catch {
    return null;
  }
  const required = ["temperature_2m", "weather_code", "relative_humidity_2m", "wind_speed_10m", "wind_direction_10m", "pressure_msl", "cloud_cover", "is_day"];
  if (required.some((key) => nOrNull(c[key]) === null)) return null;

  if (n(c.cloud_cover) < 0 || n(c.cloud_cover) > 100 || n(c.relative_humidity_2m) < 0 || n(c.relative_humidity_2m) > 100 || n(c.wind_speed_10m) < 0) return null;
  if (!WMO[n(c.weather_code)] || n(c.pressure_msl) <= 0) return null;
  if (![0, 1].includes(n(c.is_day)) || n(c.wind_direction_10m) < 0 || n(c.wind_direction_10m) > 360) return null;
  const h = (r.hourly ?? {}) as Json;
  const col = (key: string) => arr(h[key]);
  const hTime = col("time");
  const nowHour = s(c.time).slice(0, 13); // "YYYY-MM-DDTHH"

  const hourly: WeatherHour[] = [];
  // Every remaining hour of the forecast, so any day can be charted.
  for (let i = 0; i < hTime.length; i++) {
    const time = hTime[i];
    if (!validTime(time) || time.slice(0, 13) < nowHour || nOrNull(col("temperature_2m")[i]) === null || nOrNull(col("weather_code")[i]) === null) continue;
    // Open-Meteo timestamps precipitation at the END of an interval. The chart
    // labels its start. Never borrow a later reading across a missing hour.
    const end = hTime[i + 1];
    const contiguous = validTime(end) && Date.parse(end + "Z") - Date.parse(time + "Z") === 3600000;
    const rain = contiguous ? reading(col("precipitation")[i + 1]) : null;
    const nextCode = contiguous ? nOrNull(col("weather_code")[i + 1]) : null;
    const code = n(col("weather_code")[i]);
    const speed = reading(col("wind_speed_10m")[i]);
    hourly.push({
      time,
      temp: rd(n(col("temperature_2m")[i])),
      code: nextCode != null && (precipitationType(nextCode) || precipitationType(code)) ? nextCode : code,
      isDay: n(col("is_day")[i], 1) === 1,
      precipProb: contiguous ? probability(col("precipitation_probability")[i + 1]) : null,
      precip: rain == null ? null : rd(rain, 2),
      windKmh: speed == null ? null : rd(speed),
      windDir: reading(col("wind_direction_10m")[i], 360),
      humidity: reading(col("relative_humidity_2m")[i], 100),
    });
  }

  const d = (r.daily ?? {}) as Json;
  const dcol = (key: string) => arr(d[key]);
  const daily: WeatherDay[] = dcol("time")
    .slice(0, FORECAST_DAYS)
    .flatMap((t, i) => {
      const max = nOrNull(dcol("temperature_2m_max")[i]);
      const min = nOrNull(dcol("temperature_2m_min")[i]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s(t)) || !Number.isFinite(Date.parse(s(t))) || min == null || max == null || min > max || nOrNull(dcol("weather_code")[i]) == null) return [];
      return [{
        date: s(t),
        code: n(dcol("weather_code")[i]),
        max: rd(max),
        min: rd(min),
        precipProb: probability(dcol("precipitation_probability_max")[i]),
        precipSum: reading(dcol("precipitation_sum")[i]),
        uvMax: nOrNull(dcol("uv_index_max")[i]),
        sunrise: s(dcol("sunrise")[i]) || null,
        sunset: s(dcol("sunset")[i]) || null,
        windMax: nOrNull(dcol("wind_speed_10m_max")[i]),
        windDir: nOrNull(dcol("wind_direction_10m_dominant")[i]),
        gustMax: nOrNull(dcol("wind_gusts_10m_max")[i]),
        sunshineH: hours(dcol("sunshine_duration")[i]),
        precipHours: nOrNull(dcol("precipitation_hours")[i]),
      }];
    });

  const m = (r.minutely_15 ?? {}) as Json;
  const mTime = arr(m.time);
  const nowcast: WeatherQuarter[] = [];
  for (const [i, time] of mTime.entries()) {
    const amount = nOrNull(arr(m.precipitation)[i]);
    if (!validTime(time) || amount === null || amount < 0) continue;
    nowcast.push({ time: s(time), precip: rd(amount, 2), code: n(arr(m.weather_code)[i], -1) });
  }

  return {
    latitude: lat,
    longitude: lon,
    timezone: s(r.timezone) || "UTC",
    timezoneAbbr: s(r.timezone_abbreviation) || null,
    utcOffsetSec: offset,
    current: {
      temp: n(c.temperature_2m),
      feelsLike: nOrNull(c.apparent_temperature),
      humidity: n(c.relative_humidity_2m),
      dewPoint: nOrNull(c.dew_point_2m),
      windKmh: n(c.wind_speed_10m),
      gustKmh: nOrNull(c.wind_gusts_10m),
      windDir: n(c.wind_direction_10m),
      code: n(c.weather_code),
      isDay: n(c.is_day, 1) === 1,
      precip: reading(c.precipitation),
      cloudCover: n(c.cloud_cover),
      pressure: n(c.pressure_msl),
      uv: nOrNull(c.uv_index),
      visibilityM: nOrNull(c.visibility),
      time: s(c.time),
    },
    hourly,
    nowcast,
    daily,
    air,
    updatedAt: new Date().toISOString(),
  };
}

/** All forecast timestamps are wall-clock times in the selected place. */
export function forecastWindow(raw: WeatherData, localTime: string): WeatherData {
  const date = localTime.slice(0, 10);
  const hour = localTime.slice(0, 13);
  const hourly = raw.hourly.filter((h) => h.time.slice(0, 13) >= hour);
  const daily = raw.daily.filter((d) => d.date >= date);
  // Quarter-hour amounts end at their timestamp. Only show upcoming intervals.
  const end = Date.parse(localTime + "Z") + 2 * 3600_000;
  const nowcast: WeatherQuarter[] = [];
  let previous = Date.parse(localTime + "Z");
  for (const q of raw.nowcast) {
    const at = Date.parse(q.time + "Z");
    if (!Number.isFinite(at) || at <= previous) continue;
    if (at > end || at - previous > 15 * 60000) break;
    nowcast.push(q);
    previous = at;
  }
  const c = raw.current;
  const stale = Boolean(raw.stale || !freshAt(Date.parse(c.time + "Z"), Date.parse(localTime + "Z")));
  if (!stale && hourly[0]?.time.startsWith(hour) && c.time.startsWith(hour)) {
    hourly[0] = { ...hourly[0], temp: c.temp, code: c.code, isDay: c.isDay, windKmh: c.windKmh, windDir: c.windDir, humidity: c.humidity };
  }
  return { ...raw, hourly, daily, nowcast: stale ? [] : nowcast, stale };
}

/** Missing intervals cannot be treated as dry hours. */
export function precipitationTotal(hours: WeatherHour[], count = 12): number | null {
  if (hours.length < count) return null;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const { precip, time } = hours[i];
    if (precip == null || (i > 0 && Date.parse(time + "Z") - Date.parse(hours[i - 1].time + "Z") !== 3600000)) return null;
    total += precip;
  }
  return total;
}

function freshAt(instant: number, now: number) {
  return instant <= now + 15 * 60_000 && instant >= now - 30 * 60_000;
}

export function freshForecast(data: WeatherData, now = Date.now()) {
  return !data.stale && freshAt(forecastInstant(data), now);
}

/** Compare forecast instants independently of the browser time zone. */
export function forecastInstant(data: WeatherData): number {
  return Date.parse(data.current.time + "Z") - data.utcOffsetSec * 1000;
}

export function usableForecast(data: WeatherData, previous?: WeatherData, now = Date.now()): boolean {
  const instant = forecastInstant(data);
  return instant <= now + 15 * 60_000 && instant >= now - 6 * 3600_000 &&
    (!previous || instant >= forecastInstant(previous));
}
