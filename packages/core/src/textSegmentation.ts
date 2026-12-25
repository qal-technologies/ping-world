export interface SegmentTextOptions {
  locale?: string;
  includeEmpty?: boolean;
}

function getSegmenter(granularity: "word" | "sentence" | "grapheme", locale?: string): Intl.Segmenter | null {
  if (typeof Intl === "undefined" || typeof Intl.Segmenter === "undefined") return null;
  return new Intl.Segmenter(locale, { granularity });
}

/** Return Unicode-aware word tokens; punctuation and whitespace are excluded. */
export function segmentWords(text: string, locale?: string): string[] {
  const segmenter = getSegmenter("word", locale);
  if (segmenter) {
    return Array.from(segmenter.segment(text))
      .filter((part) => part.isWordLike)
      .map((part) => part.segment);
  }
  return text.match(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu) ?? [];
}

/** Return sentences without surrounding whitespace, using locale-aware boundaries when available. */
export function segmentSentences(text: string, locale?: string): string[] {
  const segmenter = getSegmenter("sentence", locale);
  const parts = segmenter
    ? Array.from(segmenter.segment(text), (part) => part.segment)
    : (text.match(/[^.!?…]+[.!?…]+[)"'’”\]]*|[^.!?…]+$/gu) ?? []);
  return parts.map((part) => part.trim()).filter((part) => /[\p{L}\p{N}]/u.test(part));
}

/** Return user-perceived characters (grapheme clusters), not UTF-16 code units. */
export function segmentCharacters(text: string, locale?: string): string[] {
  const segmenter = getSegmenter("grapheme", locale);
  return segmenter
    ? Array.from(segmenter.segment(text), (part) => part.segment)
    : Array.from(text);
}

/** Split text into logical lines. Empty lines are retained by default. */
export function segmentLines(text: string, options: SegmentTextOptions = {}): string[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  return options.includeEmpty === false ? lines.filter((line) => line.length > 0) : lines;
}

/** Split text into non-empty paragraphs separated by one or more blank lines. */
export function segmentParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n[\t ]*\n+/u)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export function countWords(text: string, locale?: string): number {
  return segmentWords(text, locale).length;
}

export function countSentences(text: string, locale?: string): number {
  return segmentSentences(text, locale).length;
}

export function countParagraphs(text: string): number {
  return segmentParagraphs(text).length;
}

export function countLines(text: string, options: SegmentTextOptions = {}): number {
  if (!text) return 0;
  return segmentLines(text, options).length;
}
