import { createProductPageMetadata } from "@/lib/seo/metadata";
import WordCounterClient from "./WordCounterClient";

export const metadata = createProductPageMetadata({
  title: "Word Counter & Text Analyzer",
  description: "Analyze Unicode-aware word and character counts, sentence and paragraph structure, reading and speaking time, frequent terms and a transparent complexity estimate locally in your browser.",
  path: "/tools/word-counter",
  keywords: ["word counter","character count","sentence count","reading time","text analysis"],
  
});

export default function WordCounterPage() {
  return <WordCounterClient />;
}
