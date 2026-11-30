"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { SegmentedControl, type SegmentOption } from "@/components/ui/segmented";

type ThemeId = "system" | "light" | "dark";
const OPTIONS: SegmentOption<ThemeId>[] = [
  { value: "system", label: "System theme", icon: Monitor, hideLabel: true },
  { value: "light", label: "Light theme", icon: Sun, hideLabel: true },
  { value: "dark", label: "Dark theme", icon: Moon, hideLabel: true },
];

/** System / Light / Dark. Nothing is selected until mounted, so server and client HTML match. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? ((theme ?? "system") as ThemeId) : null;

  return <SegmentedControl label="Colour theme" options={OPTIONS} value={current} onChange={setTheme} className={className} />;
}
