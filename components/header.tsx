import Link from "next/link";

import { LogoMark } from "@/components/logo";
import { NavLinks } from "@/components/nav-links";
import { ThemeSwitch } from "@/components/theme-switch";
import { siteConfig } from "@/lib/site";

const NAV = [
  { href: "/#test", label: "Speed test" },
  { href: "/#weather", label: "Weather" },
  { href: "/#network", label: "Connection" },
] as const;

export function Header() {
  return (
    <header className="frosted [@media(min-height:700px)]:sticky top-2 z-30 mx-auto mt-2 w-[calc(100%-1rem)] max-w-[75rem] rounded-[1.65rem] shadow-[var(--card-shadow)] sm:top-2 sm:mt-2 sm:rounded-full">
      <div className="grid px-2 sm:px-4 lg:px-6 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5 py-2 sm:h-15 sm:grid-cols-[auto_1fr_auto] lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="min-[360px]:ml-1 flex w-fit items-center gap-1 min-[360px]:gap-2 rounded-full" aria-label={siteConfig.name + " home"}>
          <LogoMark id="hdr" className="size-8 sm:size-9" />
          <span className="text-base min-[360px]:text-lg font-semibold tracking-tight sm:text-xl">{siteConfig.name}</span>
        </Link>
        <nav aria-label="Primary" className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:justify-self-center">
          <NavLinks items={NAV} />
        </nav>
        <ThemeSwitch className="justify-self-end rounded-full [&_button]:rounded-full" />
      </div>
    </header>
  );
}
