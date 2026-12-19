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
      <HomeJsonLd />
      <Header />
      <main id="main" className="page-width pt-5 sm:pt-8">
        <noscript><p className="mb-4 rounded-control border border-border bg-surface p-4">Enable JavaScript to run the speed test and load local weather.</p></noscript>
        <SpeedTest />
        <section aria-labelledby="guide-title" className="mt-8 border-t border-border pt-6">
          <h2 id="guide-title" className="text-lg font-semibold tracking-tight">Understanding your speed test</h2>
          <div className="mt-4 grid gap-5 text-sm leading-relaxed text-muted-foreground md:grid-cols-3">
            <p><strong className="font-medium text-foreground">Download and upload.</strong> Download measures how fast you receive data. Upload measures how fast you send it. Switch between Mbps and MB/s to compare your internet plan with file transfers. One byte equals eight bits.</p>
            <p><strong className="font-medium text-foreground">Ping and jitter.</strong> Ping measures round-trip delay. Jitter measures how much it varies. Open Details to see how delay changes during a transfer, which can affect calls and games.</p>
            <p><strong className="font-medium text-foreground">Comparing results.</strong> SpeedShow tests the path from your browser to Cloudflare. Pause other transfers, keep this tab open and repeat the test over Wi-Fi and Ethernet to check how your local connection affects speed.</p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
