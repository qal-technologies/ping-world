import { createProductPageMetadata } from "@/lib/seo/metadata";

import ColorsClient from "./ColorsClient";

export const metadata = createProductPageMetadata({
  title: "Color Tools & Palette Generator",
  description: "Generate color palettes, explore color harmonies, inspect values and extract colors from images locally.",
  path: "/tools/colors",
  keywords: ["color palette generator","image color extractor","color harmony","HEX RGB HSL"],
  
});

export default function ColorsPage() {
  return <ColorsClient />;
}
