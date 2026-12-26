import type { MetadataRoute } from "next";
import { PRODUCT } from "@ping-world/config";

/** Installable web-app metadata is generated from the same canonical product configuration. */
export default function manifest(): MetadataRoute.Manifest {
  const website = PRODUCT.website;
  return {
    name: PRODUCT.name,
    short_name: PRODUCT.shortName,
    description: website.applicationDescription,
    start_url: website.startUrl,
    display: website.display as MetadataRoute.Manifest["display"],
    background_color: website.backgroundColor,
    theme_color: website.themeColor,
    orientation: website.orientation as MetadataRoute.Manifest['orientation'],
    icons: [
      { src: website.logoPath, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: website.logoPath, sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };
}
