import { HeroSection, ToolsGrid, CTASection } from "@/components/shared/landing-sections";
import type { Metadata } from "next";
import { PRODUCT } from "@ping-world/config";

export const metadata: Metadata = {
  title: `${PRODUCT.name} - ${PRODUCT.tagline}`,
  description: PRODUCT.description,
  keywords: [
    PRODUCT.name,
    "Quiz Generator",
    "Creator tools",
    "Anonymous Messaging",
    "Content Editing",
    "Link Shortener",
    "PDF tools",
    "Media tools",
  ],
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ToolsGrid />
      <div className="divider h-1" />
      <CTASection />
    </>
  );
}
