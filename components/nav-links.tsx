"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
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
      const current = window.scrollY < 8 ? sections[0] : bottom ? sections.at(-1) : sections.filter((el) => el.getBoundingClientRect().top <= line).at(-1);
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
    <ul className="grid grid-cols-3 gap-0.5 rounded-full bg-muted p-1 sm:flex sm:items-center sm:gap-1">
      {items.map((n) => {
        const on = active !== null && n.href.endsWith(`#${active}`);
        return (
          <li key={n.href}>
            <a
              href={n.href}
              aria-current={on ? "location" : undefined}
              className={cn(
                "flex min-h-10 items-center justify-center rounded-full px-1 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3 md:px-5 md:text-sm",
                on ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <span>{n.label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
