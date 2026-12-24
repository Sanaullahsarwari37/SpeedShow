"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { SeriesPoint } from "@/hooks/use-live";
import type { Phase, RunResult } from "@/lib/speedtest";
import type { SpeedMetrics, SpeedResult } from "@/lib/types";
import { uid } from "@/lib/utils";

export interface TestState extends SpeedMetrics {
  fallback: boolean;
  elapsedMs: number;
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
  fallback: false,
  elapsedMs: 0,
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
  onNetworkChange?: () => void;
  onComplete?: (r: SpeedResult) => void;
}

export function useSpeedTest({ onComplete, onNetworkChange }: Options = {}) {
  const [state, setState] = useState<TestState>(EMPTY);
  const ctrlRef = useRef<AbortController | null>(null);
  const cbRef = useRef({ onComplete, onNetworkChange });
  useEffect(() => {
    cbRef.current = { onComplete, onNetworkChange };
  });

  useEffect(() => {
    const link = (navigator as Navigator & { connection?: EventTarget & { type?: string } }).connection;
    let type = link?.type;
    const changed = () => {
      cbRef.current.onNetworkChange?.();
      if (!ctrlRef.current) return;
      ctrlRef.current.abort();
      ctrlRef.current = null;
      setState({ ...EMPTY, phase: "error", error: "Connection changed. Start a new test when connected." });
    };
    // Effective speed can change during our own test. Only react to a physical link change.
    const check = () => {
      if (type && link?.type && type !== link.type) changed();
      type = link?.type;
    };
    link?.addEventListener("change", check);
    window.addEventListener("offline", changed);
    window.addEventListener("online", changed);
    return () => {
      link?.removeEventListener("change", check);
      window.removeEventListener("offline", changed);
      window.removeEventListener("online", changed);
    };
  }, []);

  const start = useCallback(async (lowData = false) => {
    if (ctrlRef.current) return;
    if (!navigator.onLine) {
      setState({ ...EMPTY, phase: "error", error: "You're offline. Reconnect and try again." });
      return;
    }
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
      const { runSpeedTest } = await import("@/lib/speedtest").catch(() => {
        throw new Error("Could not load the speed test. Check your connection and reload the page.");
      });
      if (ctrl.signal.aborted) return;
      let gotData = false;
      const series: SeriesPoint[] = [];
      const attempt = (preferBackup = false) => {
        series.length = 0;
        return runSpeedTest({
          signal: ctrl.signal,
          lowData,
          preferBackup,
          onUpdate: (u) => {
            if (ctrl.signal.aborted) return;
            if (u.bytes > 0 || u.download) gotData = true;
            const phase = u.phase;
            const point = (phase === "download" || phase === "upload") && u.live > 0 ? { phase, elapsedMs: u.elapsedMs, mbps: u.live } as const : null;
            if (point) series.push(point);
            const snapshot = series.slice();
            setState((s) => ({ ...s, ...u, series: snapshot }));
          },
        });
      };
      let r: RunResult;
      try {
        r = await attempt();
      } catch (e) {
        // One quiet retry when the very first connection fails (cold DNS/TLS, captive portal hiccup).
        if (ctrl.signal.aborted || gotData || lowData) throw e;
        await new Promise((res) => setTimeout(res, 600));
        if (ctrl.signal.aborted) throw e;
        r = await attempt(true);
      }
      if (ctrl.signal.aborted) return;
      const result: SpeedResult = { id: uid(), at: Date.now(), ...r };
      setState((s) => ({ ...s, ...r, phase: "done", running: false, live: r.download ?? 0, liveLoaded: null, result }));
      cbRef.current.onComplete?.(result);
    } catch (e) {
      if (ctrl.signal.aborted) return;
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
