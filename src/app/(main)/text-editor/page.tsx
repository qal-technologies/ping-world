import { createProductPageMetadata } from "@/lib/seo/metadata";

import EditorClient from "./EditorClient";

export const metadata = createProductPageMetadata({
  title: "Text Editor & Document Workspace",
  description: "Create and edit rich-text documents, notes and visual post cards with local-first editing and export workflows.",
  path: "/text-editor",
  keywords: ["text editor", "rich text editor", "notes", "post card maker", "document editor"],
});

export default function EditorPage() {
  return <EditorClient />;
}
