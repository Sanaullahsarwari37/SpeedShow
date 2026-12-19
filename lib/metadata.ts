import type { Metadata } from "next";
import { absoluteUrl, siteConfig } from "@/lib/site";

/** Keep page titles, share cards and canonical URLs in sync. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  const url = absoluteUrl(path);
  const image = absoluteUrl("/opengraph-image");
  const images = image ? [image] : [];
  return {
    title: { absolute: title },
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: { type: "website", url, images, siteName: siteConfig.name, locale: siteConfig.locale, title, description },
    twitter: { card: "summary_large_image", images, title, description },
  };
}
