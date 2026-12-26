import { createProductPageMetadata } from "@/lib/seo/metadata";

import CountriesClient from "./CountriesClient";
import RelatedTools from "@/components/tools/RelatedTools";

export const metadata = createProductPageMetadata({
  title: "Global Country Directory",
  description: "Explore country names, capitals, flags, currencies, calling codes, languages and geographic reference information.",
  path: "/countries",
  keywords: ["country directory","country flags","country codes","world currencies","country data"],
  
});

export default function CountriesPage() {
  return (
    <>
      <CountriesClient />
      <RelatedTools />
    </>
  );
}
