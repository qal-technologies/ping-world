import { createProductPageMetadata } from "@/lib/seo/metadata";

import PdfClient from "./PdfClient";

export const metadata = createProductPageMetadata({
  title: "PDF Tool Studio",
  description: "Create PDFs from images and text, merge and split documents, and extract text locally where supported.",
  path: "/tools/pdf",
  keywords: ["PDF converter","image to PDF","merge PDF","split PDF","PDF text extraction"],
  
});

export default function PdfPage() {
  return <PdfClient />;
}
