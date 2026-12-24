export const LOW_LIMIT = 5_000_000; // per direction
export const EDGE_CHUNK = 250_000;
export const AUTO_DELAY = 4000;

/** Reserve before dispatch so parallel requests and retries share a hard payload budget. */
export class PayloadBudget {
  remaining: number;
  constructor(limit: number) { this.remaining = limit; }

  take(requested: number) {
    const size = Math.min(this.remaining, requested);
    this.remaining -= size;
    return size;
  }
}

export function streamTarget(mbps: number, limited: boolean, upload = false, latencyMs = 0) {
  if (limited || (upload && mbps >= 2 && mbps < 10)) return 3;
  if (upload && latencyMs >= 100 && mbps >= 0.5 && mbps < 2) return 2;
  return mbps < 2 ? 1 : mbps < 10 ? 2 : mbps < 40 ? 4 : mbps < 150 ? 6 : 8;
}

/** Fit the next upload to a transfer interval, excluding the idle round trip.
 * Limit growth after a fast acknowledgement to avoid oversized retries. */
export function nextUploadSize(bytes: number, elapsedMs: number, latencyMs: number, slot = 0) {
  const transferMs = Math.max(50, elapsedMs - latencyMs);
  // Vary request durations so parallel workers do not all sit idle
  // waiting for their acknowledgements at the same time.
  const interval = Math.max(900, Math.min(1800, latencyMs * 9));
  const targetMs = interval * [1, 0.73, 1.17][slot % 3];
  return Math.round(Math.min(32_000_000, Math.max(4000, bytes * Math.min(8, targetMs / transferMs))));
}

export function median(xs: number[]) {
  if (!xs.length) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  const i = sorted.length >> 1;
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
}

/** HTTP probes cannot distinguish packet loss from a server or browser timeout. */
export function latencyStats(samples: (number | null)[]) {
  const valid = samples.filter((x): x is number => x != null);
  if (valid.length < 3) throw new Error("Too few ping responses. Please retry.");
  const changes: number[] = [];
  samples.forEach((sample, i) => {
    const previous = samples[i - 1];
    if (sample != null && previous != null) changes.push(Math.abs(sample - previous));
  });
  return {
    latency: Math.round(median(valid)! * 10) / 10,
    jitter: changes.length ? Math.round(changes.reduce((a, b) => a + b, 0) * 10 / changes.length) / 10 : null,
    missed: samples.length - valid.length,
    probes: samples.length,
  };
}

/** Prefer Cloudflare unless the warmed route is both slow and much worse than the backup. */
export function chooseServer<T extends { ms: number }>(primary?: T | null, backup?: T | null) {
  if (!primary) return backup ?? null;
  return backup && primary.ms >= Math.max(400, backup.ms * 4) ? backup : primary;
}
