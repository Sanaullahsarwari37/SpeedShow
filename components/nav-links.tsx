"use client";

import { useEffect, useState } from "react";
import { CloudSun, Gauge, Network, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Icons are named, not passed, because the header is a server component. */
const ICONS = { speed: Gauge, weather: CloudSun, network: Network } satisfies Record<string, LucideIcon>;

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
}

/**
 * Header links that highlight the section currently in view.
 * Every link keeps its text label on small screens.
 */
export function NavLinks({ items }: { items: readonly NavItem[] }) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const ids = items.map((i) => i.href.split("#")[1]).filter(Boolean);
    const sections = ids.flatMap((id) => document.getElementById(id) ?? []);
    if (!sections.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const line = Math.max(130, window.innerHeight * 0.3);
      const current = bottom ? sections.at(-1) : sections.filter((el) => el.getBoundingClientRect().top <= line).at(-1);
      setActive(current?.id ?? null);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(schedule);
    sections.forEach((el) => observer.observe(el));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [items]);

  return (
    <ul className="flex items-center justify-between gap-0.5 md:gap-2">
      {items.map((n) => {
        const on = active !== null && n.href.endsWith(`#${active}`);
        const Icon = ICONS[n.icon];
        return (
          <li key={n.href}>
            <a
              href={n.href}
              aria-current={on ? "location" : undefined}
              title={n.label}
              className={cn(
                "relative flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-control px-2 text-xs font-medium transition-colors sm:gap-2 md:px-3.5 md:text-sm",
                on ? "bg-accent text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className="size-4 max-[365px]:hidden" aria-hidden="true" />
              <span>{n.label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
