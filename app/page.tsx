import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { HomeJsonLd } from "@/components/json-ld";
import { SpeedTest } from "@/components/speed/speed-test";
import { pageMetadata } from "@/lib/metadata";
import { siteConfig } from "@/lib/site";

export const metadata = pageMetadata("/", siteConfig.title, siteConfig.description);

/** Fully static (SSG): HTML and copy ship pre-rendered; only the test widgets hydrate. */
export const dynamic = "force-static";

export default function HomePage() {
  return (
    <>
      <link rel="preconnect" href="https://speed.cloudflare.com" crossOrigin="anonymous" />
      <HomeJsonLd />
      <Header />
      <main id="main" tabIndex={-1} className="page-width pt-5 sm:pt-8">
        <noscript><p className="mb-4 rounded-control border border-border bg-surface p-4">Enable JavaScript to run the speed test and load local weather.</p></noscript>
        <SpeedTest />
      </main>
      <Footer />
    </>
  );
}
