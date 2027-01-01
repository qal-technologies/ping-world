import { createProductPageMetadata } from "@/lib/seo/metadata";

import ChatEditorClient from "./ChatEditorClient";

export const metadata = createProductPageMetadata({
  title: "Chat & Post Mockup Studio",
  description: "Create clearly labelled fictional chat and social-post mockups for storytelling, presentations and design concepts.",
  path: "/tools/chat-editor",
  keywords: ["chat mockup","social post mockup","conversation design"],
  
});

export default function ChatEditorPage() {
  return <ChatEditorClient />;
}
