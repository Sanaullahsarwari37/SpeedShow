import Link from "next/link";

import { siteConfig } from "@/lib/site";

/** Brand and privacy link. Data credits live next to the data. */
export function Footer() {
  return (
    <footer className="page-width mt-8 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
        <p className="text-sm font-medium">{siteConfig.name}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <Link href="/privacy" className="-mx-1 rounded px-1 py-1 underline-offset-4 transition-colors hover:text-foreground hover:underline">
            Privacy
          </Link>
          <span>
            © {new Date().getFullYear()} {siteConfig.brand}
          </span>
        </div>
      </div>
    </footer>
  );
}
