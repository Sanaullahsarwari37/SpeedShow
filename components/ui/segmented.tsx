"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";

import { cn, cssVars } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  /** Hide the label visually (icon-only), always or below `sm`. It stays the accessible name. */
  hideLabel?: boolean | "mobile";
}

interface Props<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label: string;
  /**
   * `radio`: a single choice (units, theme), following the WAI-ARIA radio group pattern.
   * `tabs`: switches a panel; pass `idFor` / `panelId` so tabs and panel reference each other.
   */
  kind?: "radio" | "tabs";
  idFor?: (value: T) => string;
  panelId?: string;
  size?: keyof typeof SIZE;
  className?: string;
}

const SIZE = {
  lens: "relative size-11 touch-manipulation rounded-full [&_svg]:pointer-events-none [&_svg]:size-[1.125rem]",
  sm: "min-h-8 min-w-8 px-2.5 text-xs [&_svg]:size-3.5",
  md: "min-h-8 min-w-8 px-3 text-xs [&_svg]:size-3.5",
} as const;

/**
 * The one segmented control (pill toggle) used across the site.
 * Roving tab stop: Tab enters on the selected segment, arrow keys / Home / End move and select.
 */
export function SegmentedControl<T extends string>({ options, value, onChange, label, kind = "radio", idFor, panelId, size = "sm", className }: Props<T>) {
  const lens = size === "lens";
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const selected = options.findIndex((o) => o.value === value);
  const tabStop = selected === -1 ? 0 : selected;

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const last = options.length - 1;
    // Visual order follows the reading direction.
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const next = { ArrowRight: rtl ? i - 1 : i + 1, ArrowDown: i + 1, ArrowLeft: rtl ? i + 1 : i - 1, ArrowUp: i - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const to = (next + options.length) % options.length;
    refs.current[to]?.focus();
    onChange(options[to].value);
  };

  return (
    <div role={kind === "tabs" ? "tablist" : "radiogroup"} aria-label={label} className={cn("inline-flex shrink-0 items-center border border-border", lens ? "lens-track" : "control-glass rounded-control p-0.5", className)}>
      {lens && selected >= 0 && (
        <span aria-hidden="true" className="lens" style={cssVars({ "--offset": selected * 100 + "%" })} />
      )}
      {options.map((o, i) => {
        const on = i === selected;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role={kind === "tabs" ? "tab" : "radio"}
            id={idFor?.(o.value)}
            aria-checked={kind === "radio" ? on : undefined}
            aria-selected={kind === "tabs" ? on : undefined}
            aria-controls={kind === "tabs" ? panelId : undefined}
            aria-label={o.hideLabel === true ? o.label : undefined}
            data-tip={o.hideLabel ? o.label : undefined}
            tabIndex={i === tabStop ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex max-sm:min-h-10 max-sm:min-w-10 items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors duration-200 select-none [&_svg]:shrink-0",
              SIZE[size],
              Icon && o.hideLabel === true && "px-0",
              lens ? (on ? "text-primary" : "text-muted-foreground hover:text-foreground") :
              on ? "control-glass bg-accent text-primary ring-1 ring-primary/30" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {Icon ? <Icon aria-hidden="true" /> : null}
            {o.hideLabel === true ? null : <span className={cn(o.hideLabel === "mobile" && "max-sm:sr-only")}>{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
