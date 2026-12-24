"use client";

import { useEffect } from "react";

/**
 * Scroll reveals. Mark an element with `data-reveal` (fades and rises as one
 * block) or `data-reveal="stagger"` (its children follow one after another).
 * One shared IntersectionObserver; a MutationObserver picks up content that
 * renders later (weather, connection). Scrolling itself stays native, so it
 * runs on the compositor at full frame rate.
 *
 * Content is only hidden once this runs (`html.js-reveal`), so it is always
 * visible without JavaScript and to search engines. "Reduce motion" skips it.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 767px), (hover: none) and (pointer: coarse)").matches) return;
    const root = document.documentElement;
    root.classList.add("js-reveal");

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.shown = "";
          io.unobserve(entry.target);
        }
      },
      { rootMargin: "160px 0px", threshold: 0 },
    );

    const selector = "[data-reveal]:not([data-shown])";
    const observe = (el: HTMLElement) => {
      if (el.dataset.reveal === "stagger") {
        Array.from(el.children).forEach((c, i) => (c as HTMLElement).style.setProperty("--i", String(Math.min(i, 8))));
      }
      io.observe(el);
    };
    document.querySelectorAll<HTMLElement>(selector).forEach(observe);
    // Only inspect newly inserted elements. Meter text updates need no DOM scan.
    const mo = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches(selector)) observe(node);
          node.querySelectorAll<HTMLElement>(selector).forEach(observe);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      io.disconnect();
      root.classList.remove("js-reveal");
    };
  }, []);

  return null;
}
