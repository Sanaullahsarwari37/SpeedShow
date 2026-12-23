import type { Metadata } from "next";
import { absoluteUrl, siteConfig } from "@/lib/site";

/** Keep page titles, share cards and canonical URLs in sync. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  const url = absoluteUrl(path);
  const image = absoluteUrl("/opengraph-image");
  const images = image ? [{ url: image, width: 1200, height: 630, alt: "SpeedShow internet speed test and local weather" }] : [];
  return {
    title: { absolute: title },
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: { type: "website", url, images, siteName: siteConfig.name, locale: siteConfig.locale, title, description },
    twitter: { card: "summary_large_image", images, title, description },
  };
}
