import { Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/** A card shell with a header row, matching `Surface` + `SurfaceHeader`. */
function CardShell({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("glass overflow-hidden rounded-[var(--radius-panel)]", className)}>
      <div className="flex min-h-13 items-center gap-2 border-b border-border px-5 sm:px-6">
        <Skeleton className="size-4 rounded" />
        <Skeleton className="h-3.5 w-28" />
      </div>
      {children}
    </div>
  );
}

/** Mirrors the weather grid (current conditions, hourly, details), so nothing jumps when data lands. */
export function WeatherBodySkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12" role="status" aria-busy="true" aria-label="Loading weather">
      <div className="flex min-h-[20rem] flex-col gap-3 rounded-[var(--radius-panel)] border border-white/10 bg-gradient-to-br from-slate-700 to-slate-900 p-5 [--shimmer:rgba(255,255,255,0.08)] sm:p-6 lg:col-span-6">
        <Skeleton className="h-4 w-48 bg-white/[0.07]" />
        <Skeleton className="mt-2 h-20 w-40 rounded-2xl bg-white/[0.07]" />
        <Skeleton className="h-5 w-28 bg-white/[0.07]" />
        <Skeleton className="h-4 w-52 bg-white/[0.07]" />
        <Skeleton className="mt-auto h-5 w-full rounded-[var(--radius-tile)] bg-white/[0.07]" />
      </div>
      <CardShell className="lg:col-span-6">
        <div className="grid grid-cols-2 gap-2 p-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="inset-glass flex h-[9rem] flex-col justify-center gap-3 px-3 sm:flex-row sm:items-center">
              <Skeleton className="size-12 shrink-0 rounded-control" />
              <div className="space-y-2">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-4 w-10" />
              </div>
            </div>
          ))}
        </div>
      </CardShell>
      <div className="min-w-0 space-y-3 lg:col-span-12">
        <CardShell>
          <div className="flex h-40 gap-3 overflow-hidden p-3">
            {Array.from({ length: 10 }, (_, i) => (
              <Skeleton key={i} className="w-16 shrink-0" />
            ))}
          </div>
        </CardShell>
        <CardShell>
          <div className="flex h-56 items-end gap-3 overflow-hidden px-5 pb-5">
            {Array.from({ length: 14 }, (_, i) => (
              <Skeleton key={i} className="w-8 shrink-0" style={{ height: (45 + Math.sin(i / 2.2) * 25) + "%" }} />
            ))}
          </div>
        </CardShell>
        <Skeleton className="mt-4 h-9 w-32" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}
