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
    <header className="frosted sticky top-0 z-30 border-x-0 border-t-0">
      <div className="page-width flex h-16 items-center justify-between gap-2 lg:grid md:h-20 lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="flex w-fit items-center gap-2 rounded-lg" aria-label={siteConfig.name + " home"}>
          <LogoMark id="hdr" className="size-8 sm:size-9" />
          <span className="text-lg font-semibold tracking-tight max-[439px]:hidden sm:text-xl">{siteConfig.name}</span>
        </Link>
        <nav aria-label="Primary">
          <NavLinks items={NAV} />
        </nav>
        <ThemeSwitch className="justify-self-end" />
      </div>
      <span aria-hidden="true" className="scroll-progress absolute inset-x-0 bottom-0 h-px bg-primary" />
    </header>
  );
}
