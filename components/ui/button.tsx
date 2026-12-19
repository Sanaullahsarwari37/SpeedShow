import * as React from "react";

import { cn } from "@/lib/utils";

const VARIANTS = {
  liquid: "btn-liquid",
  glass: "glass-soft text-foreground hover:bg-accent",
  ghost: "text-muted-foreground hover:bg-accent hover:text-foreground",
  outline: "border border-border bg-muted text-foreground hover:bg-accent",
  /** Solid control that sits next to a text field (same edge as the field). */
  surface: "border border-input bg-surface text-foreground hover:bg-accent",
} as const;

const SIZES = {
  sm: "min-h-9 gap-1.5 px-3 text-xs [&_svg]:size-3.5",
  md: "h-10 gap-2 px-5 text-sm [&_svg]:size-4",
  lg: "h-14 gap-2 px-9 text-base font-semibold [&_svg]:size-4",
  icon: "size-10 [&_svg]:size-4",
  "icon-sm": "size-8 [&_svg]:size-4",
} as const;

export interface ButtonStyle {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  className?: string;
}

/** Class string for anything that should look like a button (links included). */
export function buttonClass({ variant = "glass", size = "md", className }: ButtonStyle = {}) {
  return cn(
    "inline-flex shrink-0 touch-manipulation items-center justify-center rounded-control font-medium whitespace-nowrap transition-[background-color,color,box-shadow,transform,background-position] duration-200 select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Button({ variant, size, className, type = "button", ...props }: React.ComponentProps<"button"> & ButtonStyle) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...props} />;
}
