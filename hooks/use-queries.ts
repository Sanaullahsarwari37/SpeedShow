"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { forecastInstant, freshForecast, usableForecast } from "@/lib/weather";
import type { GeoPlace, NetworkInfo, WeatherData } from "@/lib/types";

export async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

const MIN = 60_000;

export function useNetworkInfo() {
  return useQuery({
    queryKey: ["network"],
    queryFn: ({ signal }) => fetchJson<NetworkInfo>("/api/network", signal),
    staleTime: 10 * MIN,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

export function useWeather(lat: number | null | undefined, lon: number | null | undefined, enabled = true, refresh = true) {
  return useQuery({
    queryKey: ["weather", lat, lon],
    queryFn: async ({ signal, client, queryKey }) => {
      const next = await fetchJson<WeatherData>(`/api/weather?lat=${lat}&lon=${lon}`, signal);
      const previous = client.getQueryData<WeatherData>(queryKey);
      if (!usableForecast(next, previous)) {
        throw new Error("The forecast is outdated.");
      }
      return next;
    },
    enabled: enabled && typeof lat === "number" && typeof lon === "number",
    staleTime: 5 * MIN,
    refetchInterval: ({ state }) => {
      if (!refresh) return false;
      if (state.error || (state.data && !freshForecast(state.data))) return 2 * MIN;
      const next = state.data && forecastInstant(state.data) + 16 * MIN;
      return next ? Math.max(2 * MIN, Math.min(15 * MIN, next - Date.now())) : 15 * MIN;
    },
    // Coming back to the tab after a while shows current conditions, not the ones from when it was opened.
    refetchOnWindowFocus: refresh,
    // The API retries the provider once. Avoid repeating that entire cycle on a 502.
    retry: (attempt, error) => attempt === 0 && error instanceof TypeError,
  });
}

export interface LatLon {
  lat: number;
  lon: number;
}

/** Debounced place search. `near` ranks nearby places first. */
export function useGeocode(query: string, near?: LatLon | null) {
  const [debounced, setDebounced] = useState(query.trim());
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  // ~10 km is plenty for ranking and keeps the cache key stable.
  const bias = near ? `&lat=${near.lat.toFixed(1)}&lon=${near.lon.toFixed(1)}` : "";
  const result = useQuery({
    queryKey: ["geocode", debounced.toLowerCase(), bias],
    queryFn: async ({ signal }) =>
      (await fetchJson<{ results: GeoPlace[] }>(`/api/geocode?q=${encodeURIComponent(debounced)}${bias}`, signal)).results,
    enabled: debounced.length >= 2,
    staleTime: 60 * MIN,
    retry: 0,
  });
  return { ...result, debounced };
}
