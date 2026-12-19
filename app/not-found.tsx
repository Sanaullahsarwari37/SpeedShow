import type { Metadata } from "next";
import Link from "next/link";

import { LogoMark } from "@/components/logo";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This SpeedShow page could not be found.",
  robots: { index: false },
  openGraph: { images: [] },
  twitter: { images: [] },
};

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4">
      <div className="glass max-w-md rounded-[var(--radius-panel)] p-8 text-center sm:p-10">
        <LogoMark id="nf" className="mx-auto mb-6 size-14" />
        <p className="text-gradient font-mono text-6xl font-semibold" aria-hidden="true">404</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-2 text-muted-foreground">The link may be old or mistyped. The speed test is one click away.</p>
        <Link href="/" className={buttonClass({ variant: "liquid", size: "md", className: "mt-6" })}>
          Go to the speed test
        </Link>
      </div>
    </main>
  );
}
