import { createProductPageMetadata } from "@/lib/seo/metadata";

import MessageClient from "./MessageClient";

export const metadata = createProductPageMetadata({
  title: "Anonymous Messages",
  description: "Create an anonymous feedback link and manage incoming messages with clear privacy and moderation controls.",
  path: "/message",
  keywords: ["anonymous messaging","anonymous feedback","private messages"],
  
});

export default function MessageLandingPage() {
  return <MessageClient />;
}
