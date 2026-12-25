import { createProductPageMetadata } from "@/lib/seo/metadata";
import WordCounterClient from "./WordCounterClient";

export const metadata = createProductPageMetadata({
  title: "Word Counter & Readability Analyzer",
  description: "Analyze word and character counts, sentence and paragraph structure, reading time, and text statistics locally in your browser.",
  path: "/tools/word-counter",
  keywords: ["word counter","character count","sentence count","reading time","text analysis"],
  
});

export default function WordCounterPage() {
  return <WordCounterClient />;
}
