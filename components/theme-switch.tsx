"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <div className={cn("flex items-center gap-1", className)} role="group" aria-label="Colour theme">
      <button type="button" className="control-glass grid size-9 place-items-center text-muted-foreground hover:bg-muted aria-pressed:bg-accent aria-pressed:text-primary"
        title="Follow system theme" aria-label="Follow system theme" aria-pressed={mounted && theme === "system"}
        onClick={() => setTheme("system")}>
        <Monitor size={16} aria-hidden="true" />
      </button>
      <button type="button" role="switch" aria-label="Dark mode" aria-checked={dark}
        className="theme-slider" onClick={() => setTheme(dark ? "light" : "dark")}>
        <Sun aria-hidden="true" />
        <Moon aria-hidden="true" />
      </button>
    </div>
  );
}
