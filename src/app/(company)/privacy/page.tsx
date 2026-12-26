import { createProductPageMetadata } from "@/lib/seo/metadata";
import PrivacyClient from './PrivacyClient';

export const metadata = createProductPageMetadata({
  title: "Privacy Policy",
  description: "Understand how Ping World handles account information, local processing, connected services and privacy controls.",
  path: "/privacy",
  keywords: ["privacy policy","data protection","local-first privacy"],
});

export default function PrivacyPage() {
  return <PrivacyClient />;
}
