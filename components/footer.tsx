import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { LogoMark } from "@/components/logo";
import { siteConfig } from "@/lib/site";

/** Compact footer: brand, the privacy promise and the one link people need. Data credits live next to the data. */
export function Footer() {
  return (
    <footer className="mx-auto mt-24 w-full max-w-7xl px-4 pb-10 sm:px-6">
      <div className="glass flex flex-col gap-5 rounded-[var(--radius-panel)] px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-3">
          <LogoMark id="ftr" className="size-9" />
          <div>
            <p className="text-sm font-semibold tracking-tight">{siteConfig.name}</p>
            <p className="text-xs text-muted-foreground">
              by <span className="text-gradient font-semibold">{siteConfig.brand}</span>
            </p>
          </div>
        </div>

        <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
          No accounts, no tracking. Results stay with you.
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <Link href="/privacy" className="-mx-1 rounded px-1 py-1 underline-offset-4 transition-colors hover:text-foreground hover:underline">
            Privacy
          </Link>
          <span>
            © {new Date().getFullYear()} {siteConfig.brand}
          </span>
          <span aria-hidden="true" className="text-border max-sm:hidden">
            |
          </span>
          <span>
            Made by <span className="font-semibold text-foreground">{siteConfig.author}</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
