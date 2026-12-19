import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { HomeJsonLd } from "@/components/json-ld";
import { SpeedTest } from "@/components/speed/speed-test";

/** Fully static (SSG): HTML and copy ship pre-rendered; only the test widgets hydrate. */
export const dynamic = "force-static";

export default function HomePage() {
  return (
    <>
      <HomeJsonLd />
      <Header />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-7 sm:px-6 sm:pt-9 lg:max-w-7xl">
        <header className="rise-in mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="text-[2rem] font-semibold tracking-tight text-balance sm:text-[2.75rem] sm:leading-[1.1]">
            Internet <span className="text-gradient">speed test</span>
          </h1>
          <p className="max-w-sm text-sm text-pretty text-muted-foreground sm:text-right">
            Keep this tab open and pause other downloads for a clearer reading.
          </p>
        </header>

        <SpeedTest />
      </main>
      <Footer />
    </>
  );
}
