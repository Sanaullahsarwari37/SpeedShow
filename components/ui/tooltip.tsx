"use client";

import { useEffect, useId, useRef } from "react";
import { Info } from "lucide-react";

/** One viewport-level tooltip for all data-tip triggers, including lazy panels. */
export function TooltipLayer() {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const bubble = ref.current!;
    let target: HTMLElement | null = null;
    let timer = 0;
    let pinned = false;
    const close = () => {
      clearTimeout(timer);
      if (target?.getAttribute("aria-describedby") === id) target.removeAttribute("aria-describedby");
      bubble.hidden = true;
      target = null;
      pinned = false;
    };
    const show = (el: HTMLElement, delay: number) => {
      close();
      target = el;
      const display = () => {
        if (!el.isConnected || !el.dataset.tip) return close();
        bubble.textContent = el.dataset.tip;
        bubble.hidden = false;
        const rect = el.getBoundingClientRect();
        const { offsetWidth: w, offsetHeight: h } = bubble;
        const x = Math.min(document.documentElement.clientWidth - w - 12, rect.left + (rect.width - w) / 2);
        const y = rect.top >= h + 18 ? rect.top - h - 9 : rect.bottom + 9;
        bubble.style.left = Math.max(12, x) + "px";
        bubble.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + "px";
        if (!el.hasAttribute("aria-describedby")) el.setAttribute("aria-describedby", id);
      };
      if (delay) timer = window.setTimeout(display, delay);
      else display();
    };
    const trigger = (e: Event) => e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tip]") : null;
    const ctl = new AbortController();
    const options = { signal: ctl.signal };
    document.addEventListener("pointerover", (e) => {
      if (e.pointerType === "touch") return;
      const el = trigger(e);
      if (el && target !== el) show(el, 280);
    }, options);
    document.addEventListener("pointerout", (e) => {
      if (!pinned && e.pointerType !== "touch" && target && trigger(e) === target &&
          !(e.relatedTarget instanceof Node && target.contains(e.relatedTarget))) close();
    }, options);
    document.addEventListener("focusin", (e) => {
      const el = trigger(e);
      if (el?.matches(":focus-visible")) show(el, 0);
    }, options);
    document.addEventListener("focusout", close, options);
    document.addEventListener("pointerdown", (e) => {
      if (trigger(e) !== target) close();
    }, options);
    document.addEventListener("click", (e) => {
      const el = trigger(e);
      if (el?.hasAttribute("data-tip-toggle")) {
        if (target === el && pinned) close();
        else {
          show(el, 0);
          pinned = true;
        }
      } else close();
    }, options);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); }, options);
    document.addEventListener("scroll", close, { ...options, capture: true });
    window.addEventListener("resize", close, options);
    return () => { ctl.abort(); close(); };
  }, [id]);
  return <div ref={ref} id={id} hidden role="tooltip" className="pointer-events-none fixed z-[100] w-max max-w-[min(17rem,85vw)] rounded-xl bg-foreground px-3 py-2 text-xs leading-relaxed text-background shadow-xl" />;
}

export function Hint({ label, text }: { label: string; text: string }) {
  return (
    <button type="button" aria-label={"About " + label} data-tip={text} data-tip-toggle=""
      className="inline-grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-primary">
      <Info className="size-3.5" aria-hidden="true" />
    </button>
  );
}
