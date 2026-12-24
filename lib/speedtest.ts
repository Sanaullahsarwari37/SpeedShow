import { abortError, probe, uploadBlob, sendUpload, requestHeaders, downUrl } from "@/lib/speed-transport";
import { chooseServer, EDGE_CHUNK, LOW_LIMIT, latencyStats, median, nextUploadSize, streamTarget, PayloadBudget } from "@/lib/measurement";
import { RecentFlow, StabilityWindow, throughput, TransferEstimate } from "@/lib/transfer";
import { coloName } from "@/lib/colos";
import type { SpeedMetrics, SpeedResult } from "@/lib/types";

export type Phase = "idle" | "download" | "latency" | "upload" | "done" | "partial" | "error";

export interface TestUpdate extends SpeedMetrics {
  fallback: boolean;
  phase: Phase;
  elapsedMs: number;
  /** Current throughput estimate, in Mbps. */
  live: number;
  /** Latest ping (ms) measured while the line is busy, during download/upload; null otherwise. */
  liveLoaded: number | null;
  /** Total bytes actually transferred so far (download + upload). */
  bytes: number;
  /** Cloudflare data centre serving the test (IATA code), once known. */
  colo: string | null;
}

export type RunResult = Omit<SpeedResult, "id" | "at">;

const STALLED_MESSAGE = "The transfer stopped responding. Check your connection and try again.";

const CFG = {
  pings: 7,
  pingGapMs: 50,
  minMs: 5000,
  maxMs: 15_000,
  tickMs: 200,
  /** The estimate must stay within `stableTolerance` of its latest value for this long. */
  stableMs: 2500,
  stableTolerance: 0.02,
  loadedEveryMs: 500,
} as const;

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

/** Per-stage byte count and monotonic clock. */
class Meter {
  total = 0;
  private readonly start = performance.now();
  add(n: number) {
    if (n > 0) this.total += n;
  }
  elapsed() {
    return performance.now() - this.start;
  }
  private readonly stability = new StabilityWindow();
  settle(rate: number | null) {
    return this.stability.sample(this.elapsed(), rate, CFG.stableMs, CFG.stableTolerance, 500);
  }
}

export interface RunOptions {
  signal: AbortSignal;
  lowData: boolean;
  preferBackup?: boolean;
  onUpdate: (u: TestUpdate) => void;
}

export async function runSpeedTest({ signal, lowData, preferBackup, onUpdate }: RunOptions): Promise<RunResult> {
  const metrics: SpeedMetrics = { download: null, upload: null, latency: null, jitter: null, loadedDown: null, loadedUp: null };
  const startedAt = performance.now();
  let colo: string | null = null;
  let fallback = false;
  let elapsedMs = 0;
  let bytes = 0;
  const emit = (phase: Phase, live = 0, liveLoaded: number | null = null) => {
    elapsedMs = performance.now() - startedAt;
    onUpdate({ ...metrics, elapsedMs, phase, live, liveLoaded, bytes, colo, fallback });
  };
  emit("latency");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  // Compare warmed endpoints without mixing their samples. A local preview cannot measure WAN speed against itself.
  const candidates = await Promise.all((local ? [false] : [false, true]).map(async (backup) => {
    try {
      await probe(signal, backup, 4500);
      const warm = await probe(signal, backup, 2500);
      return { backup, ...warm };
    } catch { return null; }
  }));
  if (signal.aborted) throw abortError();
  const [primary, secondary] = candidates;
  // Prefer the high-capacity edge unless it is unreachable or substantially slower.
  const selected = preferBackup && secondary ? secondary : chooseServer(primary, secondary);
  if (!selected) throw new Error("No test server responded. Check your connection and try again.");
  fallback = selected.backup;
  colo = selected.colo;
  const limited = lowData || fallback;
  const samples: (number | null)[] = [];
  const deadline = performance.now() + 8000;
  for (let i = 0; i < CFG.pings && performance.now() < deadline; i++) {
    if (i) await sleep(CFG.pingGapMs, signal);
    try {
      const p = await probe(signal, fallback, 2400);
      colo ??= p.colo;
      samples.push(p.ms);
    } catch {
      if (signal.aborted) throw abortError();
      samples.push(null);
    }
  }
  const stats = latencyStats(samples);
  metrics.latency = stats.latency;
  metrics.jitter = stats.jitter;
  emit("latency");
  const timeout = Math.min(10000, Math.max(4500, 3000 + 6 * stats.latency));

  async function stage(dir: "download" | "upload") {
    if (signal.aborted) throw abortError();
    const upload = dir === "upload";
    const body = upload ? uploadBlob() : null;
    const budget = new PayloadBudget(limited ? LOW_LIMIT : Infinity);
    const estimate = new TransferEstimate(dir, stats.latency);
    const meter = new Meter();
    const recent = new RecentFlow();
    const ctl = new AbortController();
    const stop = () => ctl.abort();
    signal.addEventListener("abort", stop, { once: true });
    const loaded: number[] = [];
    const workers: Promise<void>[] = [];
    let target = limited ? streamTarget(0, true) : 2;
    let active = 0;
    let completedAt: number | undefined;
    let retried = false;
    let failures = 0;
    let liveLoaded: number | null = null;
    let lastChange = 0;
    let lastScale = 0;
    let lastMove = 0;
    let lastBytes = 0;
    let stable = false;
    const initialBytes = bytes;
    emit(dir);

    async function worker(slot: number) {
      active++;
      let chunk = 16000;
      try {
        if (upload && !limited && slot > 0) await sleep(Math.min(500, slot * 160), ctl.signal);
        while (!ctl.signal.aborted && budget.remaining > 0) {
          if (slot >= target) {
            await sleep(150, ctl.signal);
            continue;
          }
          const size = budget.take(Math.min(fallback ? EDGE_CHUNK : 32000000,
            upload ? chunk : limited ? 500000 : 32000000));
          const start = performance.now();
          try {
            if (upload) {
              const status = await sendUpload(body!.slice(0, size), fallback, timeout, ctl.signal, meter);
              if (!estimate.confirm(status, size, limited ? undefined : meter.elapsed())) throw new Error("Upload rejected");
              chunk = nextUploadSize(size, performance.now() - start, stats.latency, slot);
            } else {
              const response = await fetch(downUrl(fallback, size), {
                signal: ctl.signal, cache: "no-store", headers: requestHeaders(fallback),
              });
              if (!response.ok || response.redirected || !response.body || response.headers.get("content-type")?.includes("text/html") || (fallback && response.headers.get("x-speedshow") !== "1")) throw new Error("Download failed");
              const length = response.headers.get("content-length");
              if (length !== null && Number(length) !== size) {
                await response.body.cancel();
                throw new Error("Unexpected download size");
              }
              colo = response.headers.get("cf-meta-colo") ?? colo;
              const reader = response.body.getReader();
              let received = 0;
              for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                received += value.byteLength;
                meter.add(value.byteLength);
                failures = 0;
                if (slot >= target && !limited) { await reader.cancel(); break; }
              }
              if (received !== size && slot < target) throw new Error("Incomplete download");
            }
            failures = 0;
          } catch {
            if (ctl.signal.aborted) return;
            retried = true;
            failures++;
            chunk = Math.max(4000, Math.floor(chunk / 2));
            await sleep(Math.min(1200, 150 * failures), ctl.signal);
          }
        }
      } catch (error) {
        if (!ctl.signal.aborted) throw error;
      } finally {
        active--;
        // A short transfer may finish between display ticks. Exclude that idle tail.
        if (!active && limited) completedAt = meter.elapsed();
      }
    }
    const scale = () => {
      while (workers.length < target) workers.push(worker(workers.length));
    };
    const pinger = async () => {
      while (!ctl.signal.aborted) {
        await sleep(CFG.loadedEveryMs, ctl.signal).catch(() => undefined);
        if (ctl.signal.aborted) return;
        try {
          const p = await probe(ctl.signal, fallback, 8000);
          loaded.push(p.ms);
          liveLoaded = round1(p.ms);
        } catch {
          if (!ctl.signal.aborted) liveLoaded = null;
        }
      }
    };
    scale();
    const monitor = pinger();
    try {
      for (;;) {
        await sleep(CFG.tickMs, signal);
        const t = completedAt ?? meter.elapsed();
        const measured = estimate.measuredBytes(meter.total);
        bytes = initialBytes + meter.total;
        if (measured !== lastBytes) {
          lastBytes = measured;
          lastMove = t;
        }
        if (failures > 6 || t - lastMove > timeout + 1500) throw new Error(STALLED_MESSAGE);
        const rate = limited ? throughput(measured, t) : estimate.sample(t, meter.total);
        metrics[dir] = rate;
        if (t - lastChange >= 1600 && !limited && rate != null) {
          const next = streamTarget(rate, limited, upload, stats.latency);
          lastChange = t;
          if (target !== next) {
            target = next;
            lastScale = t;
            scale();
          }
        }
        const lm = median(loaded);
        if (lm != null) metrics[upload ? "loadedUp" : "loadedDown"] = round1(lm);
        emit(dir, rate ?? 0, liveLoaded);
        const sustained = recent.matches(t, measured, rate);
        stable = meter.settle(rate) && sustained && t - lastScale >= CFG.stableMs;
        if (completedAt != null || t >= CFG.maxMs || (!limited && t >= CFG.minMs && stable)) break;
      }
      if (!metrics[dir] || meter.elapsed() - lastMove > Math.max(CFG.stableMs, stats.latency * 3)) throw new Error(STALLED_MESSAGE);
      return stable && !retried;
    } finally {
      stop();
      signal.removeEventListener("abort", stop);
      await Promise.allSettled([...workers, monitor]);
    }
  }

  const downStable = await stage("download");
  const upStable = await stage("upload");
  if (signal.aborted) throw abortError();
  return { ...metrics, server: fallback ? "SpeedShow" : colo ? coloName(colo) : "Cloudflare edge",
    colo, bytes, fallback, elapsedMs, probes: stats.probes, missed: stats.missed,
    consistency: limited ? "Limited sample" : downStable && upStable && !stats.missed ? "Stable" : "Variable" };
}
