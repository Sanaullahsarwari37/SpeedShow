"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

import { LogoMark } from "@/components/logo";
import { Button, buttonClass } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4">
      <div className="glass max-w-md rounded-[var(--radius-panel)] p-8 text-center sm:p-10">
        <LogoMark id="er" className="mx-auto mb-6 size-14" />
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-pretty text-muted-foreground">Try again, or go back to the speed test. Your saved place and settings are not affected.</p>
        <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
          <Button variant="liquid" size="md" onClick={reset}>
            <RotateCcw /> Try again
          </Button>
          <Link href="/" className={buttonClass({ variant: "ghost", size: "md" })}>
            Go to the speed test
          </Link>
        </div>
      </div>
    </main>
  );
}
