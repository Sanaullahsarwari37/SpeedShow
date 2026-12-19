"use client";

import { Clock3 } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { formatZoned, offsetLabel, offsetRelation, safeZone, zoneOffset } from "@/lib/format";

export function LocalClock({ tz }: { tz: string }) {
  const now = useNow(60_000);
  if (now === null) return null;
  const zone = safeZone(tz);
  const date = new Date(now);
  const offset = zoneOffset(date, zone);
  const time = formatZoned(date, zone, { hour: "numeric", minute: "2-digit" });
  const day = formatZoned(date, zone, { weekday: "short", day: "numeric", month: "short" });
  return (
    <button type="button" data-tip-toggle="" className="inline-flex min-h-8 items-center gap-1.5 rounded-md text-sm tabular-nums"
      data-tip={offsetLabel(offset) + " · " + offsetRelation(offset, -date.getTimezoneOffset())}>
      <Clock3 className="size-4" aria-hidden="true" />
      <span className="sr-only">Local time</span>{time} · {day}
    </button>
  );
}
