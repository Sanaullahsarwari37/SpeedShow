"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { SegmentedControl } from "@/components/ui/segmented";

const MODES = [
  { value: "system", label: "System mode", icon: Monitor, hideLabel: true },
  { value: "light", label: "Light mode", icon: Sun, hideLabel: true },
  { value: "dark", label: "Dark mode", icon: Moon, hideLabel: true },
] as const;

export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Track the preference itself, even when System resolves to Light or Dark.
  const preference = mounted && (theme === "dark" || theme === "light") ? theme : "system";
  return (
    <SegmentedControl
      label="Colour theme"
      options={MODES}
      value={preference}
      onChange={setTheme}
      size="lens"
      className={className}
    />
  );
}
