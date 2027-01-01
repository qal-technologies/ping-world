import { createProductPageMetadata } from "@/lib/seo/metadata";

import AboutClient from "./AboutClient";

export const metadata = createProductPageMetadata({
  title: "About Ping World",
  description: "Learn about Ping World, a hybrid creator and utility platform built around useful tools, thoughtful workflows and privacy-aware experiences.",
  path: "/about",
  keywords: ["about Ping World","creator tools","utility platform"],
});

export default function AboutPage () {
  return (
    <AboutClient />
  );
}