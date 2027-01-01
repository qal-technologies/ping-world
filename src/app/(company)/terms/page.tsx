import { createProductPageMetadata } from "@/lib/seo/metadata";
import TermsPage from './TermsClient';

export const metadata = createProductPageMetadata({
  title: "Terms of Service",
  description: "Review the terms that govern use of Ping World, including acceptable use, account responsibilities and service limitations.",
  path: "/terms",
  keywords: ["terms of service","acceptable use","user terms"],
});

export default function Terms() {
  return <TermsPage />;
}
