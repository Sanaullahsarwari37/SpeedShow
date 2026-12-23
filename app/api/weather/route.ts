import { getJson, json, jsonError, limit, TtlCache } from "@/lib/http";
import type { WeatherData } from "@/lib/types";
import { buildAirUrl, buildForecastUrl, freshForecast, normalizeWeather, parseAir, parseCoordinate, usableForecast } from "@/lib/weather";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Last good forecast per point: served (marked stale) when Open-Meteo is briefly down. */
const lastGood = new TtlCache<WeatherData>(6 * 60 * 60 * 1000, 300);

/** One retry after a short pause covers most transient upstream failures. */
async function withRetry<T>(load: () => Promise<T | null>): Promise<T | null> {
  return (await load()) ?? (await new Promise((r) => setTimeout(r, 400)), load());
}

/**
 * Weather for a point from Open-Meteo (free, open source, no key). Its "best match"
 * picks the highest-resolution model for each location (e.g. ICON-D2, AROME, HRRR).
 * Forecast and air quality are fetched in parallel; air quality fails soft.
 */
export async function GET(req: Request): Promise<Response> {
  const limited = limit(req, "wx", { capacity: 20, refillPerSec: 0.5 });
  if (limited) return limited;

  const { searchParams } = new URL(req.url);
  const lat = parseCoordinate(searchParams.get("lat"), -90, 90);
  const lon = parseCoordinate(searchParams.get("lon"), -180, 180);
  if (lat === null || lon === null) return jsonError("Invalid or missing lat/lon.", 400);

  const cacheKey = `${lat},${lon}`;
  // Share only concurrent work. A response body can be consumed only once,
  // so each caller gets its own Response below.
  let request = pending.get(cacheKey);
  if (!request) {
    request = loadForecast(lat, lon, cacheKey).finally(() => pending.delete(cacheKey));
    pending.set(cacheKey, request);
  }
  const data = await request;
  return data ? json(data) : jsonError("Weather is temporarily unavailable.", 502);
}

const pending = new Map<string, Promise<WeatherData | null>>();

async function loadForecast(lat: number, lon: number, cacheKey: string): Promise<WeatherData | null> {
  const key = process.env.OPEN_METEO_API_KEY || undefined;
  // Always fetched live. A server-side data cache serves an expired copy to the next
  // visitor while it refreshes, which can show a forecast that is hours old as "now".
  const [forecast, air] = await Promise.all([
    withRetry(async () => {
      const raw = await getJson(buildForecastUrl(lat, lon, key), { timeoutMs: 6000 });
      const parsed = normalizeWeather(raw, lat, lon);
      return parsed && usableForecast(parsed, lastGood.get(cacheKey)) ? parsed : null;
    }),
    getJson(buildAirUrl(lat, lon, key), { timeoutMs: 3000 }),
  ]);

  if (forecast) {
    const data = { ...forecast, air: parseAir(air) };
    lastGood.set(cacheKey, data);
    return freshForecast(data) ? data : { ...data, stale: true };
  }
  const fallback = lastGood.get(cacheKey);
  return fallback && usableForecast(fallback) ? { ...fallback, stale: true } : null;
}
