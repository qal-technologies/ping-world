export type TextComplexity = "simple" | "moderate" | "complex";

export interface TextKeyword {
  word: string;
  count: number;
}

export interface TextAnalysis {
  words: number;
  characters: number;
  charactersWithoutWhitespace: number;
  letters: number;
  numbers: number;
  sentences: number;
  paragraphs: number;
  readingTimeSeconds: number;
  speakingTimeSeconds: number;
  averageWordsPerSentence: number;
  averageWordLength: number;
  longestSentenceWords: number;
  complexity: TextComplexity;
  topKeywords: readonly TextKeyword[];
}

const STOP_WORDS = new Set([
  "a", "about", "after", "all", "also", "am", "an", "and", "any", "are", "as",
  "at", "be", "because", "been", "before", "being", "but", "by", "can", "could",
  "did", "do", "does", "for", "from", "had", "has", "have", "he", "her", "here",
  "him", "his", "how", "i", "if", "in", "into", "is", "it", "its", "just", "may",
  "me", "more", "most", "my", "no", "not", "of", "on", "one", "or", "our", "out",
  "she", "should", "so", "some", "than", "that", "the", "their", "them", "then",
  "there", "these", "they", "this", "those", "to", "too", "up", "us", "was", "we",
  "were", "what", "when", "where", "which", "who", "will", "with", "would", "you",
  "your",
]);

function segmentWords(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
    return Array.from(segmenter.segment(text))
      .filter((part) => part.isWordLike)
      .map((part) => part.segment);
  }
  return text.match(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu) ?? [];
}

function segmentCharacters(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

function segmentSentences(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
    return Array.from(segmenter.segment(text))
      .map((part) => part.segment.trim())
      .filter((part) => /[\p{L}\p{N}]/u.test(part));
  }
  return (text.match(/[^.!?…]+[.!?…]+[)"'’”\]]*|[^.!?…]+$/gu) ?? [])
    .map((part) => part.trim())
    .filter((part) => /[\p{L}\p{N}]/u.test(part));
}

function countWordsInSentence(sentence: string): number {
  return segmentWords(sentence).length;
}

/** Local Unicode-aware text analysis with transparent estimates rather than fake readability scores. */
export function analyzeText(text: string): TextAnalysis {
  if (!text.trim()) {
    return {
      words: 0, characters: 0, charactersWithoutWhitespace: 0, letters: 0,
      numbers: 0, sentences: 0, paragraphs: 0, readingTimeSeconds: 0,
      speakingTimeSeconds: 0, averageWordsPerSentence: 0, averageWordLength: 0,
      longestSentenceWords: 0, complexity: "simple", topKeywords: [],
    };
  }

  const words = segmentWords(text);
  const sentences = segmentSentences(text);
  const paragraphs = text.trim().split(/\n\s*\n+/u).map((part) => part.trim()).filter(Boolean);
  const codePoints = Array.from(text);
  const characters = segmentCharacters(text);
  const letters = codePoints.filter((character) => /\p{L}/u.test(character)).length;
  const numbers = codePoints.filter((character) => /\p{N}/u.test(character)).length;
  const charactersWithoutWhitespace = characters.filter((character) => !/\s/u.test(character)).length;
  const wordLengths = words.map((word) => segmentCharacters(word).length);
  const averageWordLength = words.length
    ? wordLengths.reduce((sum, length) => sum + length, 0) / words.length
    : 0;
  const sentenceWordCounts = sentences.map(countWordsInSentence);
  const averageWordsPerSentence = sentences.length ? words.length / sentences.length : words.length;
  const longestSentenceWords = sentenceWordCounts.length
    ? sentenceWordCounts.reduce((maximum, count) => Math.max(maximum, count), 0)
    : words.length;

  const frequency = new Map<string, number>();
  for (const word of words) {
    const normalized = word.toLocaleLowerCase();
    if (Array.from(normalized).length < 3 || STOP_WORDS.has(normalized)) continue;
    frequency.set(normalized, (frequency.get(normalized) ?? 0) + 1);
  }
  const topKeywords = [...frequency.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, 5);

  let complexity: TextComplexity = "simple";
  if (averageWordsPerSentence > 25 || averageWordLength > 6) complexity = "complex";
  else if (averageWordsPerSentence > 15 || averageWordLength > 5) complexity = "moderate";

  return {
    words: words.length,
    characters: characters.length,
    charactersWithoutWhitespace,
    letters,
    numbers,
    sentences: sentences.length,
    paragraphs: paragraphs.length,
    readingTimeSeconds: words.length ? Math.ceil((words.length / 200) * 60) : 0,
    speakingTimeSeconds: words.length ? Math.ceil((words.length / 130) * 60) : 0,
    averageWordsPerSentence: Math.round(averageWordsPerSentence * 10) / 10,
    averageWordLength: Math.round(averageWordLength * 10) / 10,
    longestSentenceWords,
    complexity,
    topKeywords,
  };
}
