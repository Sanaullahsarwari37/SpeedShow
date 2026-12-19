/** Decimal Mbps over wall time. Keep pauses in the denominator. */
export function throughput(bytes: number, ms: number) {
  return ms > 0 && bytes > 0 ? (bytes * 8) / (ms * 1000) : null;
}

export class TransferEstimate {
  private readonly direction: "download" | "upload";
  private confirmed = 0;
  private baseline?: { ms: number; bytes: number };

  constructor(direction: "download" | "upload") {
    this.direction = direction;
  }

  confirm(status: number, size: number) {
    if (status < 200 || status >= 300) return false;
    this.confirmed += size;
    return true;
  }

  sample(ms: number, transferred: number) {
    // Count only completed uploads. Timing the whole stage avoids spikes from
    // multiple parallel requests finishing in the same millisecond.
    if (this.direction === "upload") return throughput(this.confirmed, ms);
    if (ms < 1000) return null;
    // Drop the first second of ramp-up, then weight every second equally.
    this.baseline ??= { ms, bytes: transferred };
    return throughput(transferred - this.baseline.bytes, ms - this.baseline.ms);
  }
}
