import { createProductPageMetadata } from "@/lib/seo/metadata";

import ToolsClient from "./ToolsClient";

export const metadata = createProductPageMetadata({
  title: "Browse All Tools",
  description: "Explore Ping World’s tools for social engagement, rich content editing, privacy, media workflows and everyday calculations.",
  path: "/tools",
  keywords: ["free online tools","productivity tools","creator tools","utility suite"],
  
});

export default function ToolsPage() {
  return <ToolsClient />;
}
