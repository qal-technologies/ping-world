import { createProductPageMetadata } from "@/lib/seo/metadata";
import { redirect } from "next/navigation";

export const metadata = createProductPageMetadata({
  title: "Text Notes",
  description: "This legacy notes route redirects to the canonical text editor and notes workspace.",
  path: "/tools/notes",
  keywords: ["notes","text editor"],
  noIndex: true,
});

export default function NotesPage() {
  // Redirect legacy notes tool route to the canonical rich text editor route
  redirect("/text-editor");
}
