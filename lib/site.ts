/** Only publish an origin. Ignore credentials, paths, query strings and malformed configuration. */
export function resolveSiteUrl(explicit?: string, productionHost?: string): string | null {
  for (const candidate of [explicit?.trim(), productionHost && "https://" + productionHost.trim()]) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) continue;
      return url.origin;
    } catch {
      // Try the production hostname if a custom URL was mistyped.
    }
  }
  return null;
}

const origin = resolveSiteUrl(
  process.env.NEXT_PUBLIC_SITE_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL ?? (process.env.VERCEL_ENV === "production" ? process.env.VERCEL_URL : undefined),
);

/** Single source of truth for brand, SEO copy and URLs. */
export const siteConfig = {
  name: "SpeedShow",
  brand: "TalkNest",
  /** The person who designed and built the site (footer credit and page metadata). */
  author: "Sanaullah Sarwari",
  title: "Internet Speed Test – Download, Upload & Ping | SpeedShow",
  description: "Test download and upload speeds, ping and jitter in your browser. Check your internet provider, local weather and air quality with SpeedShow.",
  locale: "en_US",
  url: origin,
  preview: process.env.VERCEL_ENV === "preview",
  themeColor: { light: "#f3f7fa", dark: "#08111d" },
} as const;

export const absoluteUrl = (path = "/") => siteConfig.url ? new URL(path, siteConfig.url).href : undefined;
