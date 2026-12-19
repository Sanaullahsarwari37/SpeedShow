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

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden="true" style={style} className={cn("skeleton relative overflow-hidden rounded-lg bg-foreground/[0.07]", className)} />;
}
