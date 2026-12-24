"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Check, ChevronDown, Globe2, Share2, ShieldCheck, X, Zap } from "lucide-react";

import { NetworkCard } from "@/components/network-card";
import { SpeedReadout } from "@/components/speed/readout";
import { LatencyTile, SpeedSummary, UnitSwitch } from "@/components/speed/result-tiles";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/primitives";
import { Surface } from "@/components/ui/surface";
import type { Units } from "@/components/weather/weather-card";
import { WeatherSection } from "@/components/weather/weather-section";
import { useNetworkInfo } from "@/hooks/use-queries";
import { useSpeedTest } from "@/hooks/use-speed-test";
import { useStoredState } from "@/hooks/use-stored";
import { useFlash } from "@/hooks/use-ui";
import { coloName } from "@/lib/colos";
import { formatBytes, formatMs, speedLabel, type RateUnit } from "@/lib/format";
import { rateConnection } from "@/lib/rating";
import { AUTO_DELAY } from "@/lib/measurement";
import { TIER_TONE } from "@/lib/theme";
import type { GeoPlace } from "@/lib/types";
import { copyText, joinParts } from "@/lib/utils";

// Keep charting and activity recommendations out of the initial bundle.
const LiveChart = dynamic(() => import("@/components/speed/live-chart").then(m => m.LiveChart), {
  loading: () => <div role="status" className="min-h-32 text-sm text-muted-foreground">Loading chart…</div>,
});
const ReadyFor = dynamic(() => import("@/components/speed/ready-for").then(m => m.ReadyFor));


/* ----------------------------- storage validators ----------------------------- */

const isPlace = (x: unknown): x is GeoPlace | null => {
  if (x === null) return true;
  if (!x || typeof x !== "object") return false;
  const p = x as Record<string, unknown>;
  return typeof p.name === "string" && typeof p.latitude === "number" && typeof p.longitude === "number" && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;
};
const isUnits = (v: unknown): v is Units => v === "c" || v === "f";
const isRateUnit = (v: unknown): v is RateUnit => v === "bits" || v === "bytes";

const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";

type BrowserConnection = EventTarget & { saveData?: boolean; type?: string };
const connection = () => (navigator as Navigator & { connection?: BrowserConnection }).connection;
const metered = (link?: BrowserConnection) => link?.saveData === true || link?.type === "cellular";

export function SpeedTest() {
  const network = useNetworkInfo();
  const [place, setPlace] = useStoredState<GeoPlace | null>("speedshow:weather-place", null, isPlace);
  const [units, setUnits] = useStoredState<Units>("speedshow:units", "c", isUnits);
  const [rateUnit, setRateUnit] = useStoredState<RateUnit>("speedshow:rate-unit", "bits", isRateUnit);
  const [shared, flashShared] = useFlash(1800);

  const homeLat = network.data?.latitude;
  const homeLon = network.data?.longitude;
  const near = React.useMemo(() => (homeLat != null && homeLon != null ? { lat: homeLat, lon: homeLon } : null), [homeLat, homeLon]);

  const { state, start, stop } = useSpeedTest({
    onNetworkChange: () => void network.refetch(),
  });
  const { phase, running, result } = state;
  const [expanded, setExpanded] = React.useState(false);
  const live = running && (phase === "download" || phase === "upload");

  const [savedLow, setLow, ready] = useStoredState("speedshow:low-data", false, isBoolean);
  const [conserve, setConserve] = React.useState(false);
  const testSection = React.useRef<HTMLElement>(null);
  const [automatic, setAutomatic] = React.useState(true);
  const [countdown, setCountdown] = React.useState(AUTO_DELAY / 1000);
  const lowData = savedLow || conserve;
  React.useEffect(() => {
    const link = connection();
    let previous = false;
    const sync = () => {
      const current = metered(link);
      // Throughput changes also emit "change". Respect a manual override until
      // the connection actually switches back to a metered link.
      if (current === previous) return;
      previous = current;
      setConserve(current);
      if (current) setAutomatic(false);
    };
    sync();
    link?.addEventListener("change", sync);
    return () => link?.removeEventListener("change", sync);
  }, []);
  React.useEffect(() => {
    if (!ready || !automatic || lowData || running) return;
    let timer: number | undefined;
    const leaveTest = () => {
      clearInterval(timer);
      setAutomatic(false);
    };
    const schedule = () => {
      clearInterval(timer);
      if (location.hash === "#weather" || location.hash === "#network" || !navigator.onLine) {
        leaveTest();
        return;
      }
      if (document.hidden) return;
      const deadline = performance.now() + AUTO_DELAY;
      setCountdown(AUTO_DELAY / 1000);
      timer = window.setInterval(() => {
        const left = deadline - performance.now();
        if (left > 0) {
          setCountdown(Math.ceil(left / 1000));
          return;
        }
        leaveTest();
        // Recheck at dispatch in case focus moved during hydration or scrolling.
        const bounds = testSection.current?.getBoundingClientRect();
        if (document.hidden || !navigator.onLine || !bounds || bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
        if (document.activeElement?.closest("#weather, #network")) return;
        if (metered(connection())) {
          setConserve(true);
          return;
        }
        void start(false);
      }, 250);
    };
    schedule();
    window.addEventListener("hashchange", schedule);
    window.addEventListener("offline", leaveTest);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", schedule);
      window.removeEventListener("offline", leaveTest);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [ready, automatic, lowData, running, start]);

  // Stable callbacks keep the memoised cards below from re-rendering during a test.
  const refetchNetwork = network.refetch;
  const retryNetwork = React.useCallback(() => void refetchNetwork(), [refetchNetwork]);
  // Earlier versions kept a test history in this browser; the feature is gone, so clear what's left.
  React.useEffect(() => {
    try {
      localStorage.removeItem("speedshow:history:v2");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const rating = expanded && result ? rateConnection(result) : null;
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
  const provider = network.isFetching && !network.data ? "Detecting…" : network.isError ? null : network.data?.isp ?? network.data?.org;
  const server = state.fallback ? "SpeedShow · limited" : colo ? "Cloudflare · " + coloName(colo) : phase === "idle" ? "Automatic" : phase === "latency" ? "Selecting server" : phase === "error" ? "Unavailable" : "Cloudflare";
  const retest = () => {
    setAutomatic(false);
    void refetchNetwork();
    void start(lowData);
  };

  return (
    <div className="space-y-4 sm:space-y-5" onFocusCapture={event => {
      if (automatic && event.target.closest("#weather, #network")) setAutomatic(false);
    }}>
      {!network.isError && network.data?.vpn.detected ? (
        <p role="status" className="rise-in mx-auto flex w-fit max-w-full items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          Possible VPN or proxy. Results reflect the current route.
        </p>
      ) : null}

      {/* ───────────── Speed test ───────────── */}
      <section ref={testSection} id="test" aria-label="Internet speed test" className="grid scroll-mt-4 grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
        <Surface as="div" className="rise-in lg:col-span-12">
          <div className="meter-well relative px-3 pb-4 pt-3 sm:px-5">
            <div className="flex items-center justify-between gap-2 md:absolute md:inset-x-5 md:top-4">
              <h1 className="text-base font-semibold tracking-tight sm:text-lg">
                <span className="max-[400px]:sr-only">Internet </span>Speed test
              </h1>
              <UnitSwitch unit={rateUnit} onChange={setRateUnit} />
            </div>
            <SpeedReadout state={state} unit={rateUnit} onIntent={() => setAutomatic(false)} onToggle={running ? stop : retest} />
            <div className="mx-auto flex min-h-9 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs text-muted-foreground">
              {automatic && !lowData && !running && (
                <Button size="sm" onPointerDown={() => setAutomatic(false)} onClick={() => setAutomatic(false)}>Cancel auto-start</Button>
              )}
              <span>{running ? formatBytes(state.bytes) + " transferred" : result ? result.consistency :
                lowData ? "Up to 10 MB of test data" : automatic ? "Starts in " + countdown + "s · May use hundreds of MB" : "May use hundreds of MB"}</span>
            </div>
            {state.error && <p role="alert" className="mx-auto max-w-sm px-3 text-center text-sm text-muted-foreground">{state.error}</p>}
          </div>
          <SpeedSummary state={state} unit={rateUnit} />
          {/* Screen readers hear each stage once and the final result, not every live figure. */}
          <p className="sr-only" aria-live="polite">
            {phase === "partial" ? "Download measured. Upload unavailable. Select Test again to retry." : phase === "done" && result
              ? `Test complete. Download ${speedLabel(result.download, rateUnit)}, upload ${speedLabel(result.upload, rateUnit)}, ping ${formatMs(result.latency)} milliseconds.`
              : running
                ? { idle: "Starting the speed test.", download: "Measuring download speed.", latency: "Connecting.", upload: "Measuring upload speed." }[phase as "idle" | "download" | "latency" | "upload"]
                : ""}
          </p>
          <div className="grid min-w-0 gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6">
            <div className="flex min-w-0 items-center gap-3 text-xs">
              <Globe2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="line-clamp-2 break-words font-medium">{network.data?.source === "local-preview" ? "Local server · " : ""}{provider || "Provider unavailable"}</p>
                <p className="mt-0.5 break-words text-muted-foreground">Test server · {server}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 max-sm:[&_button]:flex-1">
              <Button size="sm" variant="ghost" aria-expanded={expanded} aria-controls="speed-details" onClick={() => { setAutomatic(false); setExpanded(!expanded); }}>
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
          {expanded && (
            <>
              <Surface as="div" className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <p id="data-label" className="text-sm font-medium">Low data</p>
                  <p id="data-note" className="text-xs text-muted-foreground">Limit test payload to 10 MB. Short tests may underestimate speed.</p>
                </div>
                <button type="button" role="switch" aria-checked={lowData} aria-labelledby="data-label" aria-describedby="data-note"
                  disabled={running} onClick={() => { setConserve(false); setLow(!lowData); }}
                  className="control-glass group flex h-8 w-14 shrink-0 items-center rounded-full border border-input p-1 aria-checked:bg-[var(--action)] disabled:opacity-60">
                  <span className="size-5 rounded-full bg-muted-foreground shadow-sm transition-transform group-aria-checked:translate-x-6 group-aria-checked:bg-primary-foreground" />
                </button>
              </Surface>
              <Surface as="div" pad="md">
                <LiveChart unit={rateUnit} series={state.series} live={live} elapsedMs={state.elapsedMs} />
              </Surface>
              <LatencyTile state={state} />
              <p className="text-xs text-muted-foreground">
                The dial uses a nonlinear scale. Test data · {formatBytes(state.bytes)}. {state.fallback ? "Limited test to the SpeedShow server." : result ? "Measured through your network to Cloudflare." : ""}
                {result && <span> {result.missed} of {result.probes} idle HTTP probes missed. {result.consistency === "Limited sample" ? "Short transfers can underestimate faster connections." : ""}</span>}
              </p>
              {rating && result ? (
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
            </>
          )}
        </div>
      </section>

      {/* ───────────── Weather & local time ───────────── */}
      <WeatherSection
        place={place}
        placeLabel={placeLabel}
        detecting={network.isPending}
        testing={live}
        near={near}
        onSelectPlace={setPlace}
        retryNetwork={retryNetwork}
        units={units}
        onUnits={setUnits}
      />

      {/* ───────────── Connection ───────────── */}
      <section id="network" aria-label="Network" className="scroll-mt-4 pt-6 sm:pt-10">
        <div data-reveal="stagger" className="grid grid-cols-1">
          <NetworkCard key={network.data?.ip} data={network.data} isLoading={network.isPending} isError={network.isError} isFetching={network.isFetching} onRetry={retryNetwork} />
        </div>
      </section>
    </div>
  );
}
