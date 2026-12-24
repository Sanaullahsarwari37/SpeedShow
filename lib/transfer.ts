/** Decimal Mbps over wall time. Keep pauses in the denominator. */
export function throughput(bytes: number, ms: number) {
  return ms > 0 && bytes > 0 ? (bytes * 8) / (ms * 1000) : null;
}

export class TransferEstimate {
  private readonly direction: "download" | "upload";
  private confirmed = 0;
  private lastAckMs?: number;
  private firstDataMs?: number;
  private baseline?: { ms: number; bytes: number };

  private readonly acknowledgements: { ms: number; size: number }[] = [];
  private readonly rampMs: number;

  constructor(direction: "download" | "upload", latencyMs = 0) {
    // Allow several round trips for congestion control on slower routes.
    this.rampMs = Math.max(1000, Math.min(3000, latencyMs * 6));
    this.direction = direction;
  }

  confirm(status: number, size: number, elapsedMs?: number) {
    if (!Number.isInteger(status) || status < 200 || status >= 300 || !Number.isSafeInteger(size) || size <= 0) return false;
    if (elapsedMs != null && (!Number.isFinite(elapsedMs) || elapsedMs < (this.lastAckMs ?? 0))) return false;
    this.confirmed += size;
    if (elapsedMs != null) {
      this.lastAckMs = elapsedMs;
      this.firstDataMs ??= elapsedMs;
      // Parallel requests can finish in the same frame. Exclude the entire
      // initial burst so it cannot inflate the post-ramp rate.
      if (elapsedMs - this.firstDataMs >= this.rampMs) {
        this.baseline ??= { ms: elapsedMs, bytes: this.confirmed };
        if (elapsedMs - this.baseline.ms < 16) this.baseline.bytes = this.confirmed;
        else this.acknowledgements.push({ ms: elapsedMs, size });
      }
    }
    return true;
  }

  measuredBytes(transferred: number) {
    return this.direction === "upload" ? this.confirmed : transferred;
  }

  sample(ms: number, transferred: number) {
    if (this.direction === "upload") {
      if (this.baseline && ms - this.baseline.ms > 2000) {
        // Average equal-duration windows shifted across one second. A request
        // contributes only to windows containing its acknowledgement. Middle
        // bytes count fully, and pauses remain in the elapsed wall time.
        const start = this.baseline.ms;
        const span = Math.min(1000, ms - start - 2000);
        let bytes = 0;
        for (const ack of this.acknowledgements) {
          bytes += ack.size * Math.min(1, (ack.ms - start) / span, (ms - ack.ms) / span);
        }
        return throughput(bytes, ms - start - span);
      }
      // Acknowledge whole requests only. Keep a provisional full-stage rate until
      // the post-ramp interval covers at least a second of parallel completions.
      const end = this.lastAckMs != null && ms - this.lastAckMs <= 200 ? this.lastAckMs : ms;
      if (this.baseline && this.lastAckMs != null && this.lastAckMs - this.baseline.ms >= 1000) {
        return throughput(this.confirmed - this.baseline.bytes, end - this.baseline.ms);
      }
      return throughput(this.confirmed, end);
    }
    if (transferred <= 0) return null;
    this.firstDataMs ??= ms;
    if (ms - this.firstDataMs < this.rampMs) return null;
    // Drop the initial ramp-up, then weight every second equally.
    this.baseline ??= { ms, bytes: transferred };
    return throughput(transferred - this.baseline.bytes, ms - this.baseline.ms);
  }
}

/** Compare recent byte flow to the whole estimate before accepting an early finish. */
export class RecentFlow {
  private points: { ms: number; bytes: number }[] = [];

  matches(ms: number, bytes: number, average: number | null) {
    this.points.push({ ms, bytes });
    const cutoff = ms - 2000;
    while (this.points.length > 1 && this.points[1].ms <= cutoff) this.points.shift();
    const start = this.points[0];
    const recent = throughput(bytes - start.bytes, ms - start.ms);
    return average != null && start.ms <= cutoff && recent != null && Math.abs(recent - average) <= average * 0.15;
  }
}

/** Require continuous samples. A suspended browser tab cannot establish stability. */
export class StabilityWindow {
  private samples: { time: number; rate: number }[] = [];

  sample(time: number, rate: number | null, duration: number, tolerance: number, maxGap: number) {
    const last = this.samples.at(-1);
    if (last && (time <= last.time || time - last.time > maxGap)) this.samples = [];
    if (rate == null || !Number.isFinite(rate) || rate <= 0) {
      this.samples = [];
      return false;
    }
    this.samples.push({ time, rate });
    const cutoff = time - duration;
    while (this.samples.length > 1 && this.samples[1].time <= cutoff) this.samples.shift();
    return this.samples[0].time <= cutoff && this.samples.every((s) => Math.abs(s.rate - rate) <= rate * tolerance);
  }
}
