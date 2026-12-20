/** Decimal Mbps over wall time. Keep pauses in the denominator. */
export function throughput(bytes: number, ms: number) {
  return ms > 0 && bytes > 0 ? (bytes * 8) / (ms * 1000) : null;
}

export class TransferEstimate {
  private readonly direction: "download" | "upload";
  private confirmed = 0;
  private firstDataMs?: number;
  private baseline?: { ms: number; bytes: number };

  constructor(direction: "download" | "upload") {
    this.direction = direction;
  }

  confirm(status: number, size: number) {
    if (status < 200 || status >= 300) return false;
    this.confirmed += size;
    return true;
  }

  measuredBytes(transferred: number) {
    return this.direction === "upload" ? this.confirmed : transferred;
  }

  sample(ms: number, transferred: number) {
    // Count only completed uploads. Timing the whole stage avoids spikes from
    // multiple parallel requests finishing in the same millisecond.
    if (this.direction === "upload") return throughput(this.measuredBytes(transferred), ms);
    if (transferred <= 0) return null;
    this.firstDataMs ??= ms;
    if (ms - this.firstDataMs < 1000) return null;
    // Drop the first second of ramp-up, then weight every second equally.
    this.baseline ??= { ms, bytes: transferred };
    return throughput(transferred - this.baseline.bytes, ms - this.baseline.ms);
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
