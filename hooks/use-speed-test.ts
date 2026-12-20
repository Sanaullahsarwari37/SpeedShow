"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { SeriesPoint } from "@/hooks/use-live";
import { isAbort, runSpeedTest, type Phase, type RunResult } from "@/lib/speedtest";
import type { SpeedMetrics, SpeedResult } from "@/lib/types";
import { uid } from "@/lib/utils";

export interface TestState extends SpeedMetrics {
  phase: Phase;
  running: boolean;
  series: SeriesPoint[];
  /** Latest throughput sample, Mbps. */
  live: number;
  /** Ping (ms) measured right now while the line is busy; null outside download/upload. */
  liveLoaded: number | null;
  /** Data transferred by the test so far, bytes. */
  bytes: number;
  server: string | null;
  colo: string | null;
  error: string | null;
  result: SpeedResult | null;
}

const EMPTY: TestState = {
  phase: "idle",
  series: [],
  running: false,
  live: 0,
  liveLoaded: null,
  bytes: 0,
  download: null,
  upload: null,
  latency: null,
  jitter: null,
  loadedDown: null,
  loadedUp: null,
  server: null,
  colo: null,
  error: null,
  result: null,
};


interface Options {
  onComplete?: (r: SpeedResult) => void;
  /** Extra info stored with each result. */
  getMeta?: () => Pick<SpeedResult, "ip" | "isp">;
}

export function useSpeedTest({ onComplete, getMeta }: Options = {}) {
  const [state, setState] = useState<TestState>(EMPTY);
  const ctrlRef = useRef<AbortController | null>(null);
  const cbRef = useRef({ onComplete, getMeta });
  useEffect(() => {
    cbRef.current = { onComplete, getMeta };
  });

  const start = useCallback(async () => {
    if (ctrlRef.current) return;
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setState({ ...EMPTY, phase: "latency", running: true });
    const interrupt = () => {
      if (!document.hidden || ctrlRef.current !== ctrl) return;
      ctrl.abort();
      ctrlRef.current = null;
      setState((s) => s.phase === "upload" && s.download != null
        ? { ...s, phase: "partial", running: false, upload: null, liveLoaded: null }
        : { ...EMPTY, phase: "error", error: "Test stopped when the tab was hidden. Keep this tab visible and try again." });
    };
    document.addEventListener("visibilitychange", interrupt);

    try {
      let gotData = false;
      const attempt = () =>
        runSpeedTest({
          signal: ctrl.signal,
          onUpdate: (u) => {
            if (ctrl.signal.aborted) return;
            if (u.bytes > 0 || u.download) gotData = true;
            const phase = u.phase;
            const point = phase === "download" || (phase === "upload" && u.upload != null) ? { phase, elapsedMs: u.elapsedMs, mbps: u.live } as const : null;
            setState((s) => ({ ...s, ...u, series: point ? [...s.series, point] : s.series }));
          },
        });
      let r: RunResult;
      try {
        r = await attempt();
      } catch (e) {
        // One quiet retry when the very first connection fails (cold DNS/TLS, captive portal hiccup).
        if (ctrl.signal.aborted || isAbort(e) || gotData) throw e;
        await new Promise((res) => setTimeout(res, 600));
        if (ctrl.signal.aborted) throw e;
        r = await attempt();
      }
      if (ctrl.signal.aborted) return;
      const result: SpeedResult = { id: uid(), at: Date.now(), ...r, ...cbRef.current.getMeta?.() };
      setState((s) => ({ ...s, ...r, phase: "done", running: false, live: r.download ?? 0, liveLoaded: null, result }));
      cbRef.current.onComplete?.(result);
    } catch (e) {
      if (ctrl.signal.aborted || isAbort(e)) return;
      setState((s) => {
        // Only the upload failed. Keep measured results without publishing a complete test.
        if (s.phase === "upload" && s.download != null) {
          return { ...s, phase: "partial", running: false, upload: null, live: s.download, liveLoaded: null };
        }
        return {
          ...s, phase: "error", running: false, liveLoaded: null, download: null,
          error: e instanceof Error ? e.message : "The speed test failed. Test again.",
        };
      });
    } finally {
      document.removeEventListener("visibilitychange", interrupt);
      if (ctrlRef.current === ctrl) ctrlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    ctrlRef.current?.abort();
    ctrlRef.current = null;
    setState(EMPTY);
  }, []);

  useEffect(
    () => () => {
      ctrlRef.current?.abort();
      ctrlRef.current = null;
    },
    [],
  );

  return { state, start, stop };
}
