import { createProductPageMetadata } from "@/lib/seo/metadata";

import IpLocatorClient from "./IpLocatorClient";

export const metadata = createProductPageMetadata({
  title: "IP Address Lookup",
  description: "Inspect public IP address information such as network provider and approximate region. Results are not a precise location of a person or device.",
  path: "/tools/ip-locator",
  keywords: ["IP lookup","IP address information","GeoIP","network provider"],
  
});

export default function IpLocatorPage() {
  return <IpLocatorClient />;
}
