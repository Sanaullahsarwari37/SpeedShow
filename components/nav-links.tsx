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
    // Select the last section in the top band. IntersectionObserver tracks
    // layout changes and native swipes without reading each box every frame.
    if (!("IntersectionObserver" in window)) return;
    const footer = document.querySelector("footer");
    const visible = new Set<Element>();
    let atEnd = false;
    const update = () => {
      const section = atEnd ? sections.at(-1) : sections.findLast(el => visible.has(el));
      if (section) setActive(section.id);
    };
    // The final card can be shorter than the remaining viewport.
    const end = new IntersectionObserver(([entry]) => {
      atEnd = entry.intersectionRatio >= 0.5;
      update();
    }, { threshold: 0.5 });
    if (footer) end.observe(footer);

    let band: IntersectionObserver | undefined;
    let height = 0;
    const observe = () => {
      // Ignore small resizes caused by the phone's address bar during swipes.
      if (Math.abs(innerHeight - height) < 100) return;
      height = innerHeight;
      const bottom = Math.max(0, height - Math.max(130, Math.round(height * 0.3)));
      band?.disconnect();
      visible.clear();
      band = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target);
          else visible.delete(entry.target);
        }
        update();
      }, { rootMargin: "0px 0px -" + bottom + "px 0px" });
      sections.forEach(el => band?.observe(el));
    };
    observe();
    window.addEventListener("resize", observe);
    return () => {
      band?.disconnect();
      end.disconnect();
      window.removeEventListener("resize", observe);
    };
  }, [items]);

  return (
    <ul className="control-glass grid grid-cols-3 gap-0.5 rounded-full p-1 md:flex md:items-center md:gap-1">
      {items.map((n) => {
        const on = active !== null && n.href.endsWith(`#${active}`);
        return (
          <li key={n.href}>
            <a
              href={n.href}
              aria-current={on ? "location" : undefined}
              className={cn(
                "flex min-h-10 items-center justify-center rounded-full px-1 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3 lg:px-5 md:text-sm",
                on ? "btn-liquid" : "text-muted-foreground hover:bg-accent hover:text-foreground",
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
