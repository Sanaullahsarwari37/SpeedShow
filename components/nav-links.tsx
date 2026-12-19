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
 * Text labels from `md` up; icon buttons with the same accessible names on smaller screens.
 */
export function NavLinks({ items }: { items: readonly NavItem[] }) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const ids = items.map((i) => i.href.split("#")[1]).filter(Boolean);
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        // The first section (in page order) whose band crosses the reading line wins.
        setActive(ids.find((id) => seen.get(id)) ?? null);
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    const observe = () =>
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (el) io.observe(el);
      });
    observe();
    // Weather renders after hydration; pick it up when it appears.
    const t = setTimeout(observe, 1500);
    return () => {
      clearTimeout(t);
      io.disconnect();
    };
  }, [items]);

  return (
    <ul className="flex items-center gap-0.5 md:gap-2">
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
                "relative flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors duration-300 md:px-3.5",
                on ? "bg-accent text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              <span className="max-md:sr-only">{n.label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
