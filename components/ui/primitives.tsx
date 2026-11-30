import * as React from "react";
import type { LucideIcon } from "lucide-react";

import { TONES, type Tone } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Pill label: ratings, IP version, "Your location"… */
export function Chip({ tone = "neutral", icon: Icon, className, children }: { tone?: Tone; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[0.7rem] font-medium whitespace-nowrap", TONES[tone], className)}>
      {Icon ? <Icon className="size-3" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/**
 * Section intro: eyebrow, title, and either a quiet note (`aside`) or controls (`actions`) at the end.
 * Controls drop below the title on narrow screens.
 */
export function SectionIntro({
  id,
  eyebrow,
  title,
  aside,
  actions,
  actionsClassName,
}: {
  id: string;
  eyebrow: string;
  title: string;
  aside?: React.ReactNode;
  actions?: React.ReactNode;
  actionsClassName?: string;
}) {
  return (
    <div data-reveal="" className="mb-4 flex flex-col gap-3 px-1 sm:mb-5 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <p className="flex items-center gap-2 text-[0.7rem] font-semibold tracking-[0.16em] text-primary uppercase">
          <span aria-hidden="true" className="h-px w-6 bg-gradient-to-r from-cyan-400 to-violet-400" />
          {eyebrow}
        </p>
        <h2 id={id} className="mt-1 text-xl font-semibold tracking-tight text-balance sm:text-2xl">
          {title}
        </h2>
      </div>
      {actions ? <div className={cn("flex items-center gap-2", actionsClassName)}>{actions}</div> : null}
      {aside && !actions ? <div className="text-xs text-muted-foreground">{aside}</div> : null}
    </div>
  );
}

/** Small "live" pulse dot. */
export function LiveDot({ className, on = true }: { className?: string; on?: boolean }) {
  return (
    <span className={cn("relative flex size-1.5", className)} aria-hidden="true">
      {on ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" /> : null}
      <span className="relative inline-flex size-1.5 rounded-full bg-current" />
    </span>
  );
}

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden="true" style={style} className={cn("skeleton relative overflow-hidden rounded-lg bg-foreground/[0.07]", className)} />;
}
