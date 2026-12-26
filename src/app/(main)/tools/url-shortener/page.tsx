import { createProductPageMetadata } from "@/lib/seo/metadata";

import UrlShortenerClient from "./UrlShortenerClient";

export const metadata = createProductPageMetadata({
  title: "URL Shortener",
  description: "Create and manage short links with clear destination previews and QR-code support.",
  path: "/tools/url-shortener",
  keywords: ["URL shortener","short links","QR code","link management"],
  
});

export default function UrlShortenerPage() {
  return <UrlShortenerClient />;
}
