"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { SegmentedControl, type SegmentOption } from "@/components/ui/segmented";
import { PlaceSearch } from "@/components/weather/place-search";
import { WeatherBodySkeleton } from "@/components/weather/weather-skeleton";
import type { Units } from "@/components/weather/weather-card";
import { useWeather, type LatLon } from "@/hooks/use-queries";
import type { GeoPlace } from "@/lib/types";

const TEMP_OPTIONS: SegmentOption<Units>[] = [
  { value: "c", label: "°C" },
  { value: "f", label: "°F" },
];

const WeatherCard = dynamic(() => import("@/components/weather/weather-card"), {
  ssr: false,
  loading: WeatherBodySkeleton,
});

interface Props {
  place: GeoPlace | null;
  near: LatLon | null;
  placeLabel: string;
  detecting: boolean;
  testing: boolean;
  retryNetwork: () => void;
  onSelectPlace: (place: GeoPlace | null) => void;
  units: Units;
  onUnits: (units: Units) => void;
}

/** Search remains keyboard accessible even before the forecast comes into view. */
export const WeatherSection = React.memo(function WeatherSection({
  place, near, placeLabel, detecting, testing, retryNetwork, onSelectPlace, units, onUnits: setUnits,
}: Props) {
  const [active, setActive] = React.useState(false);
  const body = React.useRef<HTMLDivElement>(null);
  const lat = place?.latitude ?? near?.lat;
  const lon = place?.longitude ?? near?.lon;
  const hasLocation = lat != null && lon != null;
  const custom = place !== null;
  const weather = useWeather(lat, lon, active, !testing);
  React.useEffect(() => {
    if (active) return;
    const load = () => React.startTransition(() => setActive(true));
    if (location.hash === "#weather" || !("IntersectionObserver" in window)) {
      load();
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    }, { rootMargin: "240px 0px" });
    if (body.current) observer.observe(body.current);
    const navigate = () => { if (location.hash === "#weather") load(); };
    window.addEventListener("hashchange", navigate);
    return () => {
      observer.disconnect();
      window.removeEventListener("hashchange", navigate);
    };
  }, [active]);

  return (
    <section id="weather" aria-labelledby="weather-title" className="scroll-mt-4 pt-6 sm:pt-10"
      onFocusCapture={() => setActive(true)}>
      <div className="mb-4 grid grid-cols-[1fr_auto] items-center gap-3 sm:mb-5 md:grid-cols-[1fr_minmax(18rem,26rem)_auto]">
        <h2 id="weather-title" className="flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Weather
        </h2>
        <PlaceSearch onSelect={onSelectPlace} custom={custom} near={near}
          className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto" />
        <SegmentedControl label="Temperature unit" options={TEMP_OPTIONS} value={units} onChange={setUnits} size="md" />
      </div>
      <div ref={body}>
        {active ? (
          <WeatherCard key={lat + "," + lon}
            data={weather.data}
            isLoading={(!custom && detecting) || weather.isLoading}
            isError={weather.isError}
            isFetching={weather.isFetching}
            placeLabel={placeLabel}
            hasLocation={hasLocation}
            custom={custom}
            precise={place?.precise}
            onRetry={hasLocation ? () => void weather.refetch() : retryNetwork}
            units={units}
          />
        ) : <WeatherBodySkeleton />}
      </div>
    </section>
  );
});
