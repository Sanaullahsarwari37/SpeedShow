import type { RateUnit } from "./format";

// Each adjacent pair gets the same arc length so slower lines remain readable.
export const scales = {
  bits: [0, 1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 10000],
  bytes: [0, 0.1, 0.5, 1, 2, 5, 10, 25, 50, 100, 500, 1250],
};

export function dialFraction(mbps: number, unit: RateUnit) {
  if (!Number.isFinite(mbps) || mbps <= 0) return 0;
  const value = unit === "bytes" ? mbps / 8 : mbps;
  const marks = scales[unit];
  const i = marks.findIndex((mark) => mark >= value);
  if (i < 0) return 1;
  const lo = marks[i - 1];
  return (i - 1 + (value - lo) / (marks[i] - lo)) / (marks.length - 1);
}
