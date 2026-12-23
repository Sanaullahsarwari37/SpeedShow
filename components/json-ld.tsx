import { absoluteUrl, siteConfig } from "@/lib/site";

const id = (frag: string) => absoluteUrl("/#" + frag);

/** Render any schema.org object safely (escapes "<" as the Next.js docs recommend). */
export function JsonLdScript({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** Structured data for the home page: organisation, site and app. */
export function HomeJsonLd() {
  if (!siteConfig.url) return null;
  return (
    <JsonLdScript
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": id("organization"),
            name: siteConfig.brand,
            url: absoluteUrl(),
            logo: absoluteUrl("/pwa-icon/512"),
          },
          {
            "@type": "WebSite",
            "@id": id("website"),
            url: absoluteUrl(),
            name: siteConfig.name,
            description: siteConfig.description,
            inLanguage: "en",
            publisher: { "@id": id("organization") },
          },
          {
            "@type": "WebPage",
            "@id": id("page"),
            url: absoluteUrl(),
            name: siteConfig.title,
            description: siteConfig.description,
            isPartOf: { "@id": id("website") },
            mainEntity: { "@id": id("app") },
            inLanguage: "en",
          },
          {
            "@type": "WebApplication",
            "@id": id("app"),
            name: `${siteConfig.name} Internet Speed Test`,
            url: absoluteUrl(),
            description: siteConfig.description,
            applicationCategory: "UtilitiesApplication",
            operatingSystem: "Any",
            image: absoluteUrl("/opengraph-image"),
            inLanguage: "en",
            browserRequirements: "Requires JavaScript",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            publisher: { "@id": id("organization") },
            featureList: [
              "Download and upload speed",
              "Idle and loaded latency (bufferbloat)",
              "Jitter",
              "IP address and ISP lookup",
              "Live local time for any city",
              "Weather, air quality and UV index",
            ],
          },
        ],
      }}
    />
  );
}
