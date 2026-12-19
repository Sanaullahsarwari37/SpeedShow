"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Gauge, Check, ChevronDown, Globe2, Share2, ShieldCheck, X, Zap } from "lucide-react";

import { NetworkCard } from "@/components/network-card";
import { SpeedReadout } from "@/components/speed/readout";
import { LiveChart } from "@/components/speed/live-chart";
import { ReadyFor } from "@/components/speed/ready-for";
import { LatencyTile, SpeedSummary, UnitSwitch } from "@/components/speed/result-tiles";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/primitives";
import { Surface } from "@/components/ui/surface";
import type { Units } from "@/components/weather/weather-card";
import { WeatherCardSkeleton } from "@/components/weather/weather-skeleton";
import { useNetworkInfo, useWeather } from "@/hooks/use-queries";
import { useSpeedTest } from "@/hooks/use-speed-test";
import { useStoredState } from "@/hooks/use-stored";
import { useFlash } from "@/hooks/use-ui";
import { coloName } from "@/lib/colos";
import { formatBytes, formatMs, speedLabel, type RateUnit } from "@/lib/format";
import { rateConnection } from "@/lib/rating";
import { preloadEngine } from "@/lib/speedtest";
import { TIER_TONE } from "@/lib/theme";
import type { GeoPlace } from "@/lib/types";
import { copyText, joinParts } from "@/lib/utils";

/** Weather sits below the test: its code loads after the test is interactive. */
const WeatherCard = React.memo(
  dynamic(() => import("@/components/weather/weather-card"), {
    ssr: false,
    loading: () => <WeatherCardSkeleton />,
  }),
);

/* ----------------------------- storage validators ----------------------------- */

const isPlace = (x: unknown): x is GeoPlace | null => {
  if (x === null) return true;
  if (!x || typeof x !== "object") return false;
  const p = x as Record<string, unknown>;
  return typeof p.name === "string" && typeof p.latitude === "number" && typeof p.longitude === "number" && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;
};
const isUnits = (v: unknown): v is Units => v === "c" || v === "f";
const isRateUnit = (v: unknown): v is RateUnit => v === "bits" || v === "bytes";

export function SpeedTest() {
  const network = useNetworkInfo();
  const [place, setPlace] = useStoredState<GeoPlace | null>("speedshow:weather-place", null, isPlace);
  const [units, setUnits] = useStoredState<Units>("speedshow:units", "c", isUnits);
  const [rateUnit, setRateUnit] = useStoredState<RateUnit>("speedshow:rate-unit", "bits", isRateUnit);
  const [shared, flashShared] = useFlash(1800);

  const lat = place ? place.latitude : network.data?.latitude;
  const lon = place ? place.longitude : network.data?.longitude;
  const hasLocation = lat != null && lon != null;
  const weather = useWeather(lat, lon);
  const homeLat = network.data?.latitude;
  const homeLon = network.data?.longitude;
  const near = React.useMemo(() => (homeLat != null && homeLon != null ? { lat: homeLat, lon: homeLon } : null), [homeLat, homeLon]);

  const { state, start, stop } = useSpeedTest({
    getMeta: () => ({ ip: network.data?.ip, isp: network.data?.isp ?? undefined }),
  });
  const { phase, running, result } = state;
  const [expanded, setExpanded] = React.useState(false);
  const live = running && (phase === "download" || phase === "upload");

  // Auto-start like fast.com: download begins as soon as the page is interactive, on any connection (VPN included).
  // A background tab waits until it is shown, so the result isn't throttled by the browser.
  React.useEffect(() => {
    const go = () => {
      if (document.visibilityState === "hidden") return;
      document.removeEventListener("visibilitychange", go);
      void start();
    };
    if (document.visibilityState !== "hidden") return go();
    void preloadEngine();
    document.addEventListener("visibilitychange", go);
    return () => document.removeEventListener("visibilitychange", go);
  }, [start]);

  // Stable callbacks keep the memoised cards below from re-rendering during a test.
  const refetchNetwork = network.refetch;
  const refetchWeather = weather.refetch;
  const retryNetwork = React.useCallback(() => void refetchNetwork(), [refetchNetwork]);
  const retryWeather = React.useCallback(() => void (hasLocation ? refetchWeather() : refetchNetwork()), [hasLocation, refetchWeather, refetchNetwork]);
  // Earlier versions kept a test history in this browser; the feature is gone, so clear what's left.
  React.useEffect(() => {
    try {
      localStorage.removeItem("speedshow:history:v2");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const rating = result ? rateConnection(result) : null;
  const placeLabel = place
    ? joinParts([place.name, place.admin1, place.country])
    : network.data
      ? joinParts([network.data.city, network.data.country])
      : "";

  const share = async () => {
    if (!result) return;
    const text = `My internet speed on SpeedShow: ↓ ${speedLabel(result.download, rateUnit)} · ↑ ${speedLabel(result.upload, rateUnit)} · ${formatMs(result.latency)} ms ping`;
    const url = window.location.origin;
    try {
      if (navigator.share) return await navigator.share({ title: "My SpeedShow result", text, url });
    } catch {
      return; // dismissed
    }
    flashShared((await copyText(`${text} — ${url}`)) ? "done" : "failed");
  };

  const colo = result?.colo ?? state.colo;
  const provider = network.isFetching ? "Detecting…" : network.isError ? null : network.data?.isp ?? network.data?.org;
  const server = colo ? coloName(colo) : "Cloudflare";
  const retest = () => {
    void refetchNetwork();
    void start();
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {network.data?.vpn.detected ? (
        <p role="status" className="rise-in mx-auto flex w-fit max-w-full items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          Possible VPN detected. The test includes the route through your VPN.
        </p>
      ) : null}

      {/* ───────────── Speed test ───────────── */}
      <section id="test" aria-label="Internet speed test" className="grid scroll-mt-4 grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
        <div className="flex items-center justify-between gap-2 lg:col-span-12">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-3xl">
            <Gauge className="size-6 text-primary sm:size-7" aria-hidden="true" />
            <span><span className="max-[470px]:sr-only">Internet </span>Speed test</span>
          </h1>
          <UnitSwitch unit={rateUnit} onChange={setRateUnit} />
        </div>
        <div className="grid gap-4 sm:gap-5 md:grid-cols-[1.05fr_1fr] lg:col-span-12">
          <Surface as="div" className="rise-in">
            <div className="meter-well grid h-full items-center px-3 py-3 sm:py-6">
              <SpeedReadout state={state} unit={rateUnit} onToggle={running ? stop : retest} />
            </div>
          </Surface>
          <div className="grid min-w-0 gap-4 sm:gap-5">
            <SpeedSummary state={state} unit={rateUnit} />
            <Surface as="div" pad="md">
              <LiveChart unit={rateUnit} series={state.series} live={live} />
            </Surface>
          </div>
        </div>
        <Surface as="div" className="lg:col-span-12">
          <div className="flex flex-col items-center px-4">
            {phase === "error" ? (
              <div role="alert" className="flex max-w-md items-start gap-2 rounded-[var(--radius-tile)] border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                <X className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                <p>{state.error}</p>
              </div>
            ) : null}
          </div>
          {/* Screen readers hear each stage once and the final result, not every live figure. */}
          <p className="sr-only" aria-live="polite">
            {phase === "done" && result
              ? `Test complete. Download ${speedLabel(result.download, rateUnit)}, upload ${speedLabel(result.upload, rateUnit)}, ping ${formatMs(result.latency)} milliseconds.`
              : running
                ? { idle: "Starting the speed test.", download: "Measuring download speed.", latency: "Connecting.", upload: "Measuring upload speed." }[phase as "idle" | "download" | "latency" | "upload"]
                : ""}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 text-xs">
              <Globe2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate font-medium">{network.data?.source === "local-preview" ? "Local server · " : ""}{provider || "Provider unavailable"}</p>
                <p className="mt-0.5 break-words text-muted-foreground">Test server · {server.startsWith("Cloudflare") ? server : "Cloudflare · " + server}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" aria-expanded={expanded} aria-controls="speed-details" onClick={() => setExpanded(!expanded)}>
                {expanded ? "Hide details" : "Details"} <ChevronDown className={expanded ? "rotate-180" : ""} />
              </Button>
              {result && <Button size="sm" onClick={share} aria-live="polite">
                {shared === "done" ? <Check /> : shared === "failed" ? <X /> : <Share2 />}
                {shared === "done" ? "Copied" : shared === "failed" ? "Couldn't copy" : "Share"}
              </Button>}
            </div>
          </div>
        </Surface>

        <div id="speed-details" hidden={!expanded} className="space-y-4 lg:col-span-12">
          <LatencyTile state={state} />
          <p className="text-xs text-muted-foreground">
            Estimated test data · {formatBytes(state.bytes)}. This measures the route through your network to Cloudflare.
          </p>
          {expanded && rating && result ? (
            <Surface as="div" className="rise-in px-4 py-4 sm:px-5 lg:col-span-12">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                  <Chip tone={TIER_TONE[rating.tier]} icon={Zap}>
                    {rating.label}
                  </Chip>
                  <p className="min-w-0 text-sm text-pretty text-muted-foreground">{rating.blurb}</p>
                </div>
              </div>
              <div className="mt-4 border-t border-border pt-4">
                <p className="mb-2.5 text-xs font-medium text-muted-foreground">Estimated performance per device</p>
                <ReadyFor result={result} />
              </div>
            </Surface>
          ) : null}
        </div>
      </section>

      {/* ───────────── Weather & local time ───────────── */}
      <section id="weather" aria-label="Weather" className="scroll-mt-4 pt-6 sm:pt-10">
        <WeatherCard
          data={weather.data}
          isLoading={(!place && network.isPending) || weather.isLoading}
          isError={weather.isError}
          isFetching={weather.isFetching}
          placeLabel={placeLabel}
          hasLocation={hasLocation}
          custom={place !== null}
          precise={place?.precise === true}
          onSelectPlace={setPlace}
          near={near}
          onRetry={retryWeather}
          units={units}
          onUnits={setUnits}
        />
      </section>

      {/* ───────────── Connection ───────────── */}
      <section id="network" aria-label="Network" className="scroll-mt-4 pt-6 sm:pt-10">
        <div data-reveal="stagger" className="grid grid-cols-1">
          <NetworkCard data={network.data} isLoading={network.isPending} isError={network.isError} isFetching={network.isFetching} onRetry={retryNetwork} />
        </div>
      </section>
    </div>
  );
}
