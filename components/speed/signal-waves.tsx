import { memo } from "react";

// Decorative contours fade before reaching the reading. No data is encoded here.
const lines = Array.from({ length: 23 }, (_, i) => {
  const t = i / 22;
  return [
    "M -10 " + (100 + t * 190),
    "C 140 " + (20 + t * 180) + " 180 " + (355 - t * 200) + " 405 198",
    "S 750 160 820 185",
    "C 970 " + (300 - t * 200) + " 1050 " + (20 + t * 100) + " 1210 " + (95 + t * 200),
  ].join(" ");
});

export const SignalWaves = memo(function SignalWaves() {
  return (
    <svg className="signal-waves" viewBox="0 0 1200 400" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor">
      {lines.map((d, i) => <path key={i} d={d} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
});
