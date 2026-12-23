import Link from "next/link";

import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JsonLdScript } from "@/components/json-ld";
import { pageMetadata } from "@/lib/metadata";
import { absoluteUrl, siteConfig } from "@/lib/site";

export const dynamic = "force-static";

const description = "Learn how SpeedShow uses your IP address, location and browser settings for internet speed tests and weather forecasts.";

export const metadata = pageMetadata("/privacy", "Privacy | " + siteConfig.name, description);

const SECTIONS = [
  {
    h: "What we measure",
    p: "Your browser transfers test data to and from Cloudflare or a limited SpeedShow fallback server. It calculates the results locally. Sharing a result includes your download, upload and ping readings and a link to SpeedShow.",
  },
  {
    h: "Your IP address",
    p: "Our server uses your public IP address to look up your internet provider and approximate location through ipwho.is or ipapi.co. When VPN detection is enabled, it can also query ipapi.is. The app caches network lookups and VPN checks in server memory for up to ten minutes.",
  },
  {
    h: "Weather and place search",
    p: "For weather we send rounded coordinates (about 1 km precision) to Open-Meteo. The place name you type goes to Photon (OpenStreetMap search) with your approximate area (about 10 km) so nearby places rank first, and to Open-Meteo if Photon is unavailable. Requests come from our server, so your IP address is not shared and nothing that identifies you is attached.",
  },
  {
    h: "What stays on your device",
    p: "Only your settings are saved, in your browser's local storage: the place you picked for weather, temperature and speed units, low-data preference, and light or dark theme. Test results are not stored at all. Clear these any time in your browser settings.",
  },
  {
    h: "What we don't do",
    p: "No accounts, cookies for tracking, advertising, analytics profiles or selling of data.",
  },
];

export default function PrivacyPage() {
  return (
    <>
      {siteConfig.url && <JsonLdScript
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: siteConfig.name, item: absoluteUrl() },
            { "@type": "ListItem", position: 2, name: "Privacy", item: absoluteUrl("/privacy") },
          ],
        }}
      />}
      <Header />
      <main id="main" tabIndex={-1} className="page-width pt-5 sm:pt-8">
        <article className="glass mx-auto max-w-3xl rounded-[var(--radius-panel)] p-6 sm:p-10">
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
            <ol className="flex items-center gap-1.5">
              <li>
                <Link href="/" className="underline-offset-4 hover:text-foreground hover:underline">
                  Speed test
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="text-foreground">
                Privacy
              </li>
            </ol>
          </nav>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Privacy
          </h1>
          <p className="mt-3 max-w-prose text-pretty text-muted-foreground">{description}</p>
          <div className="mt-10 space-y-8">
            {SECTIONS.map((s) => (
              <section key={s.h}>
                <h2 className="text-lg font-semibold">{s.h}</h2>
                <p className="mt-2 max-w-prose leading-relaxed text-pretty text-muted-foreground">{s.p}</p>
              </section>
            ))}
          </div>
        </article>
      </main>
      <Footer />
    </>
  );
}
