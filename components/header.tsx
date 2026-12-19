import Link from "next/link";

import { LogoMark } from "@/components/logo";
import { NavLinks } from "@/components/nav-links";
import { ThemeSwitch } from "@/components/theme-switch";
import { siteConfig } from "@/lib/site";

const NAV = [
  { href: "/#test", label: "Speed test", icon: "speed" },
  { href: "/#weather", label: "Weather", icon: "weather" },
  { href: "/#network", label: "Connection", icon: "network" },
] as const;

export function Header() {
  return (
    <header className="frosted sticky top-2 z-30 mx-auto mt-2 w-[calc(100%-1rem)] max-w-[76rem] overflow-hidden rounded-[var(--radius-panel)] shadow-sm sm:top-3 sm:mt-3">
      <div className="page-width grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 py-2 sm:h-17 sm:grid-cols-[auto_1fr_auto] lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="flex w-fit items-center gap-2 rounded-lg" aria-label={siteConfig.name + " home"}>
          <LogoMark id="hdr" className="size-8 sm:size-9" />
          <span className="text-lg font-semibold tracking-tight sm:text-xl">{siteConfig.name}</span>
        </Link>
        <nav aria-label="Primary" className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:justify-self-center">
          <NavLinks items={NAV} />
        </nav>
        <ThemeSwitch className="justify-self-end" />
      </div>
      <span aria-hidden="true" className="scroll-progress absolute inset-x-0 bottom-0 h-px bg-primary" />
    </header>
  );
}
