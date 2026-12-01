/**
 * SpeedShow measurement engine: streaming, multi-connection, time-bounded, against
 * Cloudflare's global speed-test edge (speed.cloudflare.com, the servers behind
 * Cloudflare's own test).
 *
 * How it measures (the method fast.com and Ookla use):
 *  1. Latency: one warm-up request opens the connection, then a few empty requests on the
 *     quiet line. Ping is time-to-first-byte from the browser's Resource Timing minus the
 *     server's own processing time (Server-Timing); jitter is the mean change between pings.
 *  2. Download: several parallel streams, counting bytes as they arrive, so the meter moves
 *     within a fraction of a second. The live figure is the rate over the last second.
 *  3. Upload: parallel POSTs. Progress events drive the live figure, but the final speed
 *     counts only bytes the server has confirmed (completed requests), because browsers
 *     report upload progress when data enters the network buffer, not when it arrives.
 *  Like fast.com, connections are added step by step as the speed climbs (4 -> 6 -> 8 -> 12), and
 *  each direction runs until the *estimate* itself stops moving (within 2 % for 2.5 s; at least
 *  5 s, at most 15 s), so slow TCP ramp-up on high-latency lines is never cut short.
 *  The final speed is the sustained plateau: the mean of the per-second rates between their
 *  50th and 95th percentiles, which ignores the ramp-up and single bursts.
 *  While data is moving, a small request every 0.5 s measures latency under load (bufferbloat).
 */

import { coloName } from "@/lib/colos";
import type { SpeedMetrics } from "@/lib/types";

export type Phase = "idle" | "download" | "latency" | "upload" | "done" | "error";

/** Running phases in the order they happen. */
export const PHASE_ORDER = ["latency", "download", "upload"] as const;

export interface TestUpdate extends SpeedMetrics {
  phase: Phase;
  /** Live throughput (Mbps) for the active direction: the rate over the last second. */
  live: number;
  /** Latest ping (ms) measured while the line is busy, during download/upload; null otherwise. */
  liveLoaded: number | null;
  /** Total bytes actually transferred so far (download + upload). */
  bytes: number;
  /** Cloudflare data centre serving the test (IATA code), once known. */
  colo: string | null;
}

export interface RunResult extends SpeedMetrics {
  server: string;
  /** Cloudflare data centre that served the test (IATA code), when known. */
  colo: string | null;
  /** Total bytes transferred by the test. */
  bytes: number;
}

export const UNREACHABLE_MESSAGE =
  "Couldn't reach Cloudflare's test servers. Check your connection, pause any ad-blocker or firewall that blocks speed.cloudflare.com, then test again.";
const STALLED_MESSAGE = "The test stalled because no data moved for 15 seconds. Your connection may have dropped. Test again.";

const BASE = "https://speed.cloudflare.com";
const TRACE_URL = `${BASE}/cdn-cgi/trace`;

const CFG = {
  pings: 10,
  pingGapMs: 50,
  /** Parallel streams to start with; more are added as the line proves faster (see `streamsFor`). */
  startStreams: 4,
  maxDownStreams: 12,
  maxUpStreams: 8,
  downBytes: 100_000_000, // per request; streams are cut off when the stage ends
  minMs: 5000,
  maxMs: 15_000,
  windowMs: 1000,
  tickMs: 100,
  /** The estimate must stay within `stableTolerance` of its latest value for this long. */
  stableMs: 2500,
  stableTolerance: 0.02,
  loadedEveryMs: 500,
  stallMs: 15_000,
} as const;

/** fast.com-style connection scaling: faster lines get more parallel streams. */
const streamsFor = (mbps: number) => (mbps > 300 ? 12 : mbps > 100 ? 8 : mbps > 25 ? 6 : CFG.startStreams);


/** Which Cloudflare data centre serves this visitor (IATA code, e.g. "FRA"); null if unknown. Never throws. */
export async function fetchColo(signal?: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(TRACE_URL, { signal, cache: "no-store" });
    return /^colo=([A-Z]{3})$/m.exec(await res.text())?.[1] ?? null;
  } catch {
    return null; // blocked by an extension or the network
  }
}

export const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";
const abortError = () => new DOMException("Aborted", "AbortError");
const nonce = () => Math.random().toString(36).slice(2);
const round1 = (v: number) => Math.round(v * 10) / 10;
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((res, rej) => {
    if (signal.aborted) return rej(abortError());
    const onAbort = () => {
      clearTimeout(t);
      rej(abortError());
    };
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      res();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/**
 * Sustained (plateau) rate: mean of the samples between the 50th and 95th percentiles.
 * The lower half is mostly TCP ramp-up and the top 5 % short bursts; what is left is the
 * speed the line holds once it is full, which is what fast.com and Cloudflare report.
 */
function plateau(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const lo = Math.floor(s.length * 0.5);
  const kept = s.slice(lo, Math.max(lo + 1, Math.ceil(s.length * 0.95)));
  return kept.reduce((t, v) => t + v, 0) / kept.length;
}

/** Server processing time (ms) from Server-Timing, so ping is network time only. */
function serverTime(res: Response): number {
  const h = res.headers.get("server-timing");
  if (!h) return 0;
  const direct = h.match(/(?:^|,\s*)cfReq(?:uest)?Dur(?:ation)?;\s*dur=([0-9.]+)/i);
  if (direct) return +direct[1];
  let sum = 0;
  for (const m of h.matchAll(/(?:^|,\s*)cfSpeed[a-zA-Z]*;\s*dur=([0-9.]+)/gi)) sum += +m[1];
  return sum;
}

/** `signal`, also aborted after `ms` (a lost packet must not hold up the test). */
function withTimeout(signal: AbortSignal, ms: number) {
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  const t = setTimeout(stop, ms);
  signal.addEventListener("abort", stop, { once: true });
  return { signal: ctl.signal, done: () => (clearTimeout(t), signal.removeEventListener("abort", stop)) };
}

/** One empty request; returns its round-trip time (ms) and the serving data centre. Gives up after `timeoutMs`. */
async function probe(signal: AbortSignal, precise: boolean, timeoutMs = 3000): Promise<{ ms: number; colo: string | null }> {
  const url = `${BASE}/__down?bytes=0&r=${nonce()}`;
  const t0 = performance.now();
  const limit = withTimeout(signal, timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { signal: limit.signal, cache: "no-store" });
    await res.arrayBuffer();
  } finally {
    limit.done();
  }
  const wall = performance.now() - t0;
  const server = serverTime(res);
  let ms = wall;
  if (precise) {
    // Resource Timing isolates request → first byte (no DNS, queueing or body read).
    const entry = performance.getEntriesByName(url).pop() as PerformanceResourceTiming | undefined;
    if (entry && entry.requestStart > 0 && entry.responseStart > entry.requestStart) ms = entry.responseStart - entry.requestStart;
  }
  const net = ms - server;
  return { ms: net > 1 ? net : ms, colo: res.headers.get("cf-meta-colo") };
}

/** Byte counter sampled on a fixed tick: live rate over the last second, plus the per-tick history. */
class Meter {
  total = 0;
  private readonly start = performance.now();
  private readonly marks: { t: number; bytes: number }[] = [{ t: 0, bytes: 0 }];
  /** Rate over the last second at each tick after the first second, Mbps. */
  readonly rates: { t: number; mbps: number }[] = [];
  add(n: number) {
    if (n > 0) this.total += n;
  }
  elapsed() {
    return performance.now() - this.start;
  }
  /** Record a tick; returns the live rate in Mbps. */
  tick(): number {
    const t = this.elapsed();
    this.marks.push({ t, bytes: this.total });
    let from = this.marks[0];
    for (let i = this.marks.length - 1; i >= 0; i--) {
      if (this.marks[i].t <= t - CFG.windowMs) {
        from = this.marks[i];
        break;
      }
    }
    const span = Math.max(1, t - from.t);
    const mbps = ((this.total - from.bytes) * 8) / span / 1000;
    if (t >= CFG.windowMs) this.rates.push({ t, mbps });
    if (this.marks.length > 200) this.marks.splice(0, this.marks.length - 200);
    return mbps;
  }
  /** Estimate after each tick, to tell when the result has stopped moving. */
  private readonly estimates: { t: number; v: number }[] = [];
  /** Record the current estimate; true once it has stayed within the tolerance of itself for `stableMs`. */
  settle(v: number | null): boolean {
    if (v == null || v <= 0) return false;
    const t = this.elapsed();
    this.estimates.push({ t, v });
    if (this.estimates[0].t > t - CFG.stableMs) return false; // not enough history yet
    return this.estimates.filter((e) => e.t >= t - CFG.stableMs).every((e) => Math.abs(e.v - v) <= v * CFG.stableTolerance);
  }
  result(ignoreBeforeMs = 0): number | null {
    const rates = this.rates.filter((r) => r.t >= ignoreBeforeMs).map((r) => r.mbps);
    const v = plateau(rates.length >= 3 ? rates : this.rates.map((r) => r.mbps));
    if (v != null && v > 0) return v;
    const t = this.elapsed();
    return this.total > 0 && t > 0 ? (this.total * 8) / t / 1000 : null;
  }
}

/** Random, incompressible upload payload (generated once, reused by every upload). */
let payload: Blob | null = null;
function uploadBlob(): Blob {
  if (payload) return payload;
  const chunk = new Uint8Array(4 * 1024 * 1024);
  for (let i = 0; i < chunk.length; i += 65536) crypto.getRandomValues(chunk.subarray(i, i + 65536));
  payload = new Blob(Array.from({ length: 8 }, () => chunk)); // 32 MiB without 32 MiB of memory
  return payload;
}

/** Warm DNS + TLS to the test servers ahead of the test (call when the browser is idle). */
export const preloadEngine = () =>
  fetch(`${BASE}/__down?bytes=0&r=${nonce()}`, { cache: "no-store" })
    .then((r) => r.arrayBuffer())
    .catch(() => undefined);

export async function runSpeedTest({ signal, onUpdate }: { signal: AbortSignal; onUpdate: (u: TestUpdate) => void }): Promise<RunResult> {
  if (signal.aborted) throw abortError();
  try {
    performance.setResourceTimingBufferSize(1000);
  } catch {
    /* older browsers */
  }

  const metrics: SpeedMetrics = { download: null, upload: null, latency: null, jitter: null, loadedDown: null, loadedUp: null };
  let colo: string | null = null;
  let downMeter: Meter | null = null;
  let upMeter: Meter | null = null;
  const bytes = () => (downMeter?.total ?? 0) + (upMeter?.total ?? 0);
  const emit = (phase: Phase, live: number, liveLoaded: number | null) => onUpdate({ ...metrics, phase, live, liveLoaded, bytes: bytes(), colo });

  /* ---------------- 1. Latency on the quiet line ---------------- */
  // Which data centre anycast routed us to, looked up alongside the pings.
  let pinging = true;
  const coloLookup = fetchColo(signal).then((c) => {
    colo ??= c;
    if (pinging && c) emit("latency", 0, null); // show "Connected to …" straight away
    return c;
  });
  emit("latency", 0, null);
  const fail = (e: unknown): never => {
    if (signal.aborted || isAbort(e)) throw abortError();
    throw new Error(UNREACHABLE_MESSAGE);
  };
  // One warm-up opens the connection (DNS + TLS), then the pings go out 60 ms apart without
  // waiting for each other: about one round trip in total instead of one per ping.
  // The warm-up may include DNS + TLS, so it gets longer; each ping is dropped after 3 s.
  const warm = await probe(signal, true, 8000).catch(fail);
  colo ??= warm.colo;
  const settled = await Promise.allSettled(
    Array.from({ length: CFG.pings }, async (_, i) => {
      await sleep(i * CFG.pingGapMs, signal);
      return probe(signal, true);
    }),
  );
  pinging = false;
  if (signal.aborted) throw abortError();
  const pings = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value.ms] : []));
  if (!pings.length) pings.push(warm.ms); // every ping lost: fall back to the warm-up's time
  metrics.latency = round1(median(pings) ?? warm.ms);
  // Jitter: mean change between consecutive pings, in the order they were sent.
  metrics.jitter = pings.length > 1 ? round1(pings.slice(1).reduce((t, v, k) => t + Math.abs(v - pings[k]), 0) / (pings.length - 1)) : null;
  emit("latency", 0, null);

  /* ---------------- 2 & 3. Download, then upload ---------------- */
  async function stage(dir: "download" | "upload"): Promise<void> {
    const meter = new Meter();
    if (dir === "download") downMeter = meter;
    else upMeter = meter;
    const ctl = new AbortController();
    const onOuterAbort = () => ctl.abort();
    signal.addEventListener("abort", onOuterAbort, { once: true });
    const loaded: number[] = [];
    /** Upload: running total of server-confirmed bytes, with the time each request completed. */
    const acks: { t: number; bytes: number }[] = [];
    let acked = 0;
    let liveLoaded: number | null = null;
    let failures = 0;
    let fatal: Error | null = null;

    const download = async () => {
      while (!ctl.signal.aborted) {
        try {
          const res = await fetch(`${BASE}/__down?bytes=${CFG.downBytes}&r=${nonce()}`, { signal: ctl.signal, cache: "no-store" });
          if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
          colo ??= res.headers.get("cf-meta-colo");
          const reader = res.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            meter.add(value.byteLength);
          }
        } catch (e) {
          if (ctl.signal.aborted) return;
          if (++failures > 6) fatal = new Error(meter.total ? STALLED_MESSAGE : UNREACHABLE_MESSAGE);
          await sleep(200, ctl.signal).catch(() => undefined);
        }
      }
    };

    const upload = async () => {
      // Start small so even a slow line completes several requests within the stage.
      let size = 128_000;
      while (!ctl.signal.aborted) {
        const started = performance.now();
        const ok = await new Promise<boolean>((resolve) => {
          const xhr = new XMLHttpRequest();
          let sent = 0;
          const abort = () => xhr.abort();
          ctl.signal.addEventListener("abort", abort, { once: true });
          const done = (v: boolean) => {
            ctl.signal.removeEventListener("abort", abort);
            resolve(v);
          };
          xhr.open("POST", `${BASE}/__up?r=${nonce()}`);
          xhr.upload.onprogress = (e) => {
            meter.add(e.loaded - sent);
            sent = e.loaded;
          };
          xhr.onload = () => {
            meter.add(size - sent);
            acked += size;
            acks.push({ t: meter.elapsed(), bytes: acked });
            done(xhr.status >= 200 && xhr.status < 300);
          };
          xhr.onerror = () => done(false);
          xhr.onabort = () => done(true);
          xhr.send(uploadBlob().slice(0, size));
        });
        if (ctl.signal.aborted) return;
        if (!ok) {
          if (++failures > 6) fatal = new Error(meter.total ? STALLED_MESSAGE : UNREACHABLE_MESSAGE);
          await sleep(200, ctl.signal).catch(() => undefined);
          continue;
        }
        // Next request sized to take about a second at this stream's pace (256 kB … 32 MB).
        const took = Math.max(50, performance.now() - started);
        size = Math.round(Math.min(32_000_000, Math.max(64_000, (size / took) * 1000)));
      }
    };

    // Latency under load, sampled while the line is busy.
    const pinger = async () => {
      while (!ctl.signal.aborted) {
        await sleep(CFG.loadedEveryMs, ctl.signal).catch(() => undefined);
        if (ctl.signal.aborted) return;
        try {
          const p = await probe(ctl.signal, false, 10_000); // under load, slow replies are the point
          if (ctl.signal.aborted) return;
          loaded.push(p.ms);
          liveLoaded = round1(p.ms);
        } catch {
          /* a lost probe just means one sample fewer */
        }
      }
    };

    /** Upload speed from server-confirmed bytes over the later part of the stage (after the ramp-up). */
    const confirmedRate = (): number | null => {
      const from = Math.max(1500, meter.elapsed() * 0.4);
      const after = acks.filter((a) => a.t >= from);
      if (after.length < 3) return null;
      const [first, last] = [after[0], after[after.length - 1]];
      return last.t > first.t ? ((last.bytes - first.bytes) * 8) / (last.t - first.t) / 1000 : null;
    };

    const worker = dir === "download" ? download : upload;
    const maxStreams = dir === "download" ? CFG.maxDownStreams : CFG.maxUpStreams;
    let streams: number = CFG.startStreams;
    const workers: Promise<void>[] = Array.from({ length: streams }, () => worker());
    workers.push(pinger());

    try {
      let lastBytes = 0;
      let lastMove = performance.now();
      for (;;) {
        await sleep(CFG.tickMs, signal);
        if (fatal) throw fatal;
        const live = meter.tick();
        const t = meter.elapsed();
        if (meter.total !== lastBytes) {
          lastBytes = meter.total;
          lastMove = performance.now();
        } else if (performance.now() - lastMove > CFG.stallMs) {
          throw new Error(meter.total ? STALLED_MESSAGE : UNREACHABLE_MESSAGE);
        }
        // Add connections as the line proves faster (one stream can't fill a fast or distant line).
        const want = Math.min(maxStreams, streamsFor(live));
        if (t > 1000 && want > streams) for (; streams < want; streams++) workers.push(worker());
        // Provisional result while it runs (upload ignores the first 1.5 s of socket-buffer burst).
        const ignore = dir === "upload" ? 1500 : 0;
        const estimate = t < CFG.windowMs ? null : dir === "download" ? meter.result(ignore) : (confirmedRate() ?? meter.result(ignore));
        metrics[dir] = estimate;
        const lm = median(loaded);
        if (lm != null) metrics[dir === "download" ? "loadedDown" : "loadedUp"] = round1(lm);
        emit(dir, live, liveLoaded);
        const settled = meter.settle(estimate);
        if (t >= CFG.maxMs || (t >= CFG.minMs && settled)) break;
      }
      if (meter.total === 0) throw new Error(UNREACHABLE_MESSAGE);
    } finally {
      ctl.abort();
      signal.removeEventListener("abort", onOuterAbort);
      await Promise.allSettled(workers);
    }
  }

  try {
    await stage("download");
    await stage("upload");
  } catch (e) {
    if (signal.aborted || isAbort(e)) throw abortError();
    throw e instanceof Error ? e : new Error(UNREACHABLE_MESSAGE);
  }

  await Promise.race([coloLookup, new Promise((r) => setTimeout(r, 1500))]);
  return { ...metrics, server: colo ? coloName(colo) : "Cloudflare edge", colo, bytes: bytes() };
}
