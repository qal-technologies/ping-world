import type { Metadata } from "next";
import { PRODUCT } from "@ping-world/config";

export interface ProductPageMetadataOptions {
  title: string;
  description: string;
  path: string;
  keywords?: readonly string[];
  image?: string;
  noIndex?: boolean;
}

/** Shared metadata factory keeps every public route aligned with canonical product identity. */
export function createProductPageMetadata({
  title,
  description,
  path,
  keywords = [],
  image = PRODUCT.website.logoPath,
  noIndex = false,
}: ProductPageMetadataOptions): Metadata {
  const canonical = new URL(path, PRODUCT.urls.web).toString();
  const fullTitle = `${title} | ${PRODUCT.name}`;
  const imageUrl = new URL(image, PRODUCT.urls.web).toString();

  return {
    title,
    description,
    applicationName: PRODUCT.name,
    keywords: [...new Set([PRODUCT.name, ...keywords])],
    alternates: { canonical },
    robots: noIndex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName: PRODUCT.name,
      title: fullTitle,
      description,
      url: canonical,
      images: [{ url: imageUrl, alt: PRODUCT.name }],
    },
    twitter: {
      card: "summary_large_image",
      site: PRODUCT.social.x,
      title: fullTitle,
      description,
      images: [imageUrl],
    },
  };
}
