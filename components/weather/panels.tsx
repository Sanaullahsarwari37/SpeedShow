import { Surface } from "@/components/ui/surface";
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
    <div className="min-w-0 bg-[var(--surface)] px-3 py-3 sm:px-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-base font-semibold tracking-tight tabular-nums">{value}</dd>
      {note ? <dd className="text-pretty text-xs text-muted-foreground" data-tip={note}>{note}</dd> : null}
    </div>
  );
}

const hrs = (h: number) => `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)} h`;

export function SunMoon({ s }: { s: SunState }) {
  const change = s.daylightChange;
  const sunshine = s.today?.sunshineH ?? null;

  return (
    <Surface as="div" className="mt-2">
      <div className="grid items-center md:grid-cols-[0.9fr_1.1fr]">
        <div className="min-w-0 p-3 sm:p-5">
          <SkyPath key={s.midnight} s={s} />
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3">
            {([["up", "Sunrise", s.rise], ["down", "Sunset", s.set]] as const).map(([dir, label, t]) => (
              <div key={dir} className="flex flex-wrap items-center gap-x-2">
                <SunHorizonIcon dir={dir} className="size-8 sm:size-10" />
                <div>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-sm font-semibold tabular-nums sm:text-base">{t != null ? formatClock(t) : "—"}</p>
                </div>
              </div>
            ))}
          </div>
          {s.polar && <p className="mt-2 text-xs text-muted-foreground">{s.next}</p>}
        </div>
        <div className="min-w-0 border-t border-border md:border-t-0 md:border-l">
          <dl className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3">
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
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-slate-950">
              <MoonGlyph fraction={s.moon.fraction} className="size-12" />
            </span>
            <div>
              <p className="text-sm font-medium">{s.moon.name}</p>
              <p className="text-xs text-muted-foreground">{Math.round(s.moon.illumination * 100)}% illuminated</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 px-4 pb-4 text-xs tabular-nums">
            {[
              ["Moonrise", s.moonRise != null ? formatClock(s.moonRise) : "None today"],
              ["Moonset", s.moonSet != null ? formatClock(s.moonSet) : "None today"],
              ["Full moon", s.when(s.moon.nextFull)],
              ["New moon", s.when(s.moon.nextNew)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Surface>
  );
}
