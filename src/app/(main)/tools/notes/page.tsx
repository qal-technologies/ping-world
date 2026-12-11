import { COMPANY } from "@/lib/config/company";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Text Notes",
  description:
    "Keep local-first offline text notes categorized, searchable, and fully secured on your device. Backup to cloud seamlessly. Created by Qal Technologies and developer Poshcodes.",
  keywords: [
    "Offline Notes",
    "Local Text Notes",
    "Markdown Editor",
    "Note Stacking Tracker",
    "Ping World Notes",
    "Qal Technologies"
  ],
  openGraph: {
    title: "Text Notes | Ping World",
    description: "Keep local-first offline text notes categorized, searchable, and fully secured on your device. Backup to cloud seamlessly.",
    url: `${COMPANY.domain}/tools/notes`,
    siteName: "Ping World",
  },
  twitter: {
    card: "summary_large_image",
    title: "Text Notes | Ping World",
    description: "Keep local-first offline text notes categorized, searchable, and fully secured on your device. Backup to cloud seamlessly.",
  }
};

export default function NotesPage() {
  // Redirect legacy notes tool route to the canonical rich text editor route
  redirect("/text-editor");
}
