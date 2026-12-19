import { Sun as SunIcon } from "lucide-react";

import { Surface, SurfaceHeader } from "@/components/ui/surface";
import { MoonGlyph } from "@/components/weather/sky";
import { SkyPath } from "@/components/weather/sky-path";
import { SunHorizonIcon } from "@/components/weather/weather-icon";
import type { SunState } from "@/components/weather/use-sun";
import { formatClock, formatMinutes } from "@/lib/format";

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 bg-[var(--surface)] px-4 py-3.5 sm:px-5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums">{value}</dd>
      {note ? <dd className="truncate text-xs text-muted-foreground" data-tip={note}>{note}</dd> : null}
    </div>
  );
}

const hrs = (h: number) => `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)} h`;

export function SunMoon({ s }: { s: SunState }) {
  const change = s.daylightChange;
  const sunshine = s.today?.sunshineH ?? null;

  return (
    <Surface as="div" className="h-full">
      <SurfaceHeader icon={SunIcon} title="Sun & moon" actions={<span className="pe-2 text-xs text-muted-foreground tabular-nums">{s.next}</span>} />

      <div className="px-4 pt-4 pb-3 sm:px-5">
        <SkyPath s={s} />
        {s.polar ? <p className="mt-2 text-xs text-muted-foreground">{s.isUp ? "Polar day: the sun stays up all day." : "Polar night: the sun stays down all day."}</p> : null}
      </div>

      {/* Sunrise and sunset, the two times people look for first */}
      <div className="grid grid-cols-2 gap-px border-t border-border bg-border">
        {(
          [
            ["up", "Sunrise", s.rise],
            ["down", "Sunset", s.set],
          ] as const
        ).map(([dir, label, t]) => (
          <div key={dir} className="flex items-center gap-3 bg-[var(--surface)] px-4 py-3 sm:px-5">
            <SunHorizonIcon dir={dir} className="size-11 text-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-lg font-semibold tracking-tight tabular-nums">{t != null ? formatClock(t) : "—"}</p>
            </div>
          </div>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-px border-y border-border bg-border">
        <Stat
          label="Daylight"
          value={s.daylight != null ? formatMinutes(s.daylight) : "—"}
          note={change != null && Math.round(change) !== 0 ? `${change > 0 ? "+" : "−"}${formatMinutes(Math.abs(change))} tomorrow` : change != null ? "Same tomorrow" : undefined}
        />
        <Stat
          label="Sunshine"
          value={sunshine != null ? hrs(sunshine) : "—"}
          note={sunshine != null && s.daylight ? `${Math.round(((sunshine * 60) / s.daylight) * 100)}% of daylight` : undefined}
        />
        <Stat label="Solar noon" value={formatClock(s.noon)} note={`Sun peaks at ${Math.max(0, Math.round(s.peak))}°`} />
        <Stat
          label="Golden hour"
          value={s.golden ? formatClock(s.golden.down) : s.peak > 0 ? "All day" : "—"}
          note={s.golden ? `Until sunset · morning till ${formatClock(s.golden.up)}` : s.peak > 0 ? "Sun stays below 6°" : undefined}
        />
        <Stat label="First light" value={s.civil ? formatClock(s.civil.up) : "—"} note="Civil dawn" />
        <Stat label="Dark" value={s.civil ? formatClock(s.civil.down) : "—"} note="Civil dusk" />
      </dl>

      <div className="flex items-center gap-4 px-4 py-4 sm:px-5">
        {/* The moon as it looks tonight, on a night-sky disc in both themes */}
        <span className="relative grid size-20 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,#1a2142,#060912_75%)] shadow-inner ring-1 ring-black/10 dark:ring-white/10">
          <MoonGlyph fraction={s.moon.fraction} className="size-16 drop-shadow-[0_0_12px_rgba(226,232,255,0.35)]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{s.moon.name}</p>
          <p className="text-xs text-muted-foreground">{Math.round(s.moon.illumination * 100)}% illuminated</p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            <span className="whitespace-nowrap">Moonrise {s.moonRise != null ? formatClock(s.moonRise) : "none today"}</span>
            <span aria-hidden="true"> · </span>
            <span className="whitespace-nowrap">Moonset {s.moonSet != null ? formatClock(s.moonSet) : "none today"}</span>
          </p>
        </div>
        <dl className="shrink-0 text-end text-xs text-muted-foreground">
          <div>
            <dt className="inline">Full moon </dt>
            <dd className="inline font-medium text-foreground">{s.when(s.moon.nextFull)}</dd>
          </div>
          <div className="mt-1">
            <dt className="inline">New moon </dt>
            <dd className="inline font-medium text-foreground">{s.when(s.moon.nextNew)}</dd>
          </div>
        </dl>
      </div>
    </Surface>
  );
}
