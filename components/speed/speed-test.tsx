"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Check, Play, RotateCcw, Share2, ShieldCheck, Square, X, Zap } from "lucide-react";

import { NetworkCard } from "@/components/network-card";
import { SpeedGauge } from "@/components/speed/gauge";
import { LiveChart } from "@/components/speed/live-chart";
import { ReadyFor } from "@/components/speed/ready-for";
import { LatencyTile, SpeedTile } from "@/components/speed/result-tiles";
import { Button } from "@/components/ui/button";
import { Chip, SectionIntro } from "@/components/ui/primitives";
import { Surface } from "@/components/ui/surface";
import type { Units } from "@/components/weather/weather-card";
import { WeatherCardSkeleton } from "@/components/weather/weather-skeleton";
import { useNetworkInfo, useWeather } from "@/hooks/use-queries";
import { useSpeedTest } from "@/hooks/use-speed-test";
import { useStoredState } from "@/hooks/use-stored";
import { useFlash } from "@/hooks/use-ui";
import { coloDistanceKm, coloName, formatDistance } from "@/lib/colos";
import { formatBytes, formatMs, speedLabel, type RateUnit } from "@/lib/format";
import { rateConnection } from "@/lib/rating";
import { PHASE_ORDER, preloadEngine, type Phase } from "@/lib/speedtest";
import { METRICS, TIER_TONE } from "@/lib/theme";
import type { GeoPlace } from "@/lib/types";
import { cn, copyText, cssVars, joinParts } from "@/lib/utils";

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

/* ----------------------------- pieces ----------------------------- */

const ORDER: Phase[] = [...PHASE_ORDER, "done"];

function Steps({ phase }: { phase: Phase }) {
  const at = ORDER.indexOf(phase);
  return (
    <ol className="relative mx-auto flex w-full max-w-sm items-center gap-1.5" aria-label="Test progress">
      {PHASE_ORDER.map((id, i) => {
        const m = METRICS[id === "latency" ? "ping" : id];
        const active = at === i;
        const done = at > i;
        const Icon = done ? Check : m.icon;
        return (
          <li
            key={id}
            aria-current={active ? "step" : undefined}
            aria-label={`${m.label}: ${done ? "done" : active ? "in progress" : "waiting"}`}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 rounded-full border px-1 py-2 text-[0.7rem] font-medium transition-colors duration-300",
              active && m.text,
              active
                ? "border-current bg-surface shadow-sm"
                : done
                  ? "border-border bg-foreground/[0.04] text-foreground"
                  : "border-border text-muted-foreground",
            )}
          >
            <Icon className={cn("size-3", (active || done) && m.text, active && "animate-pulse")} aria-hidden="true" />
            {m.label}
          </li>
        );
      })}
    </ol>
  );
}

/* ----------------------------- main ----------------------------- */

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
  const target = phase === "download" || phase === "upload" ? state.live : phase === "done" ? (state.download ?? 0) : 0;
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

  // The test server (nearest Cloudflare data centre on the network path) and how far away it is.
  const colo = result?.colo ?? state.colo;
  const km = coloDistanceKm(colo, network.data?.latitude, network.data?.longitude);
  const serverLabel = colo ? `${coloName(colo)}${km != null ? ` · ${formatDistance(km)}` : ""}` : (result?.server ?? "Cloudflare");

  const status = {
    idle: "Ready to test your connection",
    download: state.liveLoaded != null ? `Measuring download · ping ${formatMs(state.liveLoaded)} ms under load` : "Measuring download speed…",
    latency: colo ? `Connected to ${serverLabel}` : "Measuring idle latency…",
    upload: state.liveLoaded != null ? `Measuring upload · ping ${formatMs(state.liveLoaded)} ms under load` : "Measuring upload speed…",
    done: `Tested via ${serverLabel}`,
    error: "",
  }[phase];

  return (
    <div className="space-y-4 sm:space-y-5">
      {network.data?.vpn.detected ? (
        <p role="status" className="rise-in mx-auto flex w-fit max-w-full items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          Possible VPN detected. The test includes the route through your VPN.
        </p>
      ) : null}

      {/* ───────────── Bento: test ───────────── */}
      <section id="test" aria-label="Internet speed test" className="grid scroll-mt-28 grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
        <Surface
          as="div"
          variant="console"
          data-running={running}
          data-done={phase === "done"}
          className="beam rise-in flex flex-col justify-between p-4 sm:p-6 lg:col-span-7 lg:row-span-3"
          style={cssVars({ "--d": "0.08s" })}
        >
          <div aria-hidden="true" className="dial-grid" />
          <Steps phase={phase} />
          <SpeedGauge key={phase} mbps={target} phase={phase} unit={rateUnit} className="mt-3" />

          <div className="relative mt-2 flex flex-col items-center gap-2.5">
            {running ? (
              <Button variant="outline" size="lg" onClick={stop} className="min-w-44">
                <Square className="fill-current" /> Stop
              </Button>
            ) : (
              <Button variant="liquid" size="lg" onClick={() => void start()} className="min-w-44">
                {phase === "idle" ? <Play className="fill-current" /> : <RotateCcw />}
                {phase === "idle" ? "Start test" : "Test again"}
              </Button>
            )}
            {status && <p className="min-h-4 text-center text-xs text-muted-foreground">{status}</p>}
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
          <div className="relative mt-5 flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
            <span className="truncate">Cloudflare · {colo ?? "Auto"}</span>
            <span className="shrink-0 font-mono tabular-nums">{formatBytes(state.bytes)} estimated</span>
          </div>
        </Surface>

        <div className="rise-in lg:col-span-5" style={cssVars({ "--d": "0.16s" })}>
          <SpeedTile state={state} unit={rateUnit} onUnit={setRateUnit} />
        </div>
        <div className="rise-in lg:col-span-5" style={cssVars({ "--d": "0.24s" })}>
          <LatencyTile state={state} />
        </div>
        <Surface as="div" variant="console" className="rise-in lg:col-span-5" style={cssVars({ "--d": "0.32s" })}>
          <LiveChart unit={rateUnit} series={state.series} live={live} />
        </Surface>

        {rating && result ? (
          <Surface as="div" className="rise-in px-4 py-4 sm:px-5 lg:col-span-12">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <Chip tone={TIER_TONE[rating.tier]} icon={Zap}>
                  {rating.label}
                </Chip>
                <p className="min-w-0 text-sm text-pretty text-muted-foreground">{rating.blurb}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="hidden text-xs text-muted-foreground tabular-nums md:inline">
                  via {serverLabel} · {formatBytes(state.bytes)} used
                </span>
                <Button size="sm" onClick={share} aria-live="polite">
                  {shared === "done" ? <Check /> : shared === "failed" ? <X /> : <Share2 />}
                  {shared === "done" ? "Copied to clipboard" : shared === "failed" ? "Couldn't copy" : "Share result"}
                </Button>
              </div>
            </div>
            <div className="mt-4 border-t border-border pt-4">
              <p className="mb-2.5 text-xs font-medium text-muted-foreground">Estimated performance per device</p>
              <ReadyFor result={result} />
            </div>
          </Surface>
        ) : null}
      </section>

      {/* ───────────── Weather & local time ───────────── */}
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

      {/* ───────────── Connection ───────────── */}
      <section id="network" aria-labelledby="network-title" className="scroll-mt-24 pt-10 sm:pt-14">
        <SectionIntro id="network-title" eyebrow="Network" title="Your connection" />
        <div data-reveal="stagger" className="grid grid-cols-1">
          <NetworkCard data={network.data} isLoading={network.isPending} isError={network.isError} isFetching={network.isFetching} onRetry={retryNetwork} />
        </div>
      </section>
    </div>
  );
}
