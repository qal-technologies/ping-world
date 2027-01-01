export interface SegmentTextOptions {
  locale?: string;
  includeEmpty?: boolean;
}

const unicodeWordPattern = (() => {
  try {
    return new RegExp("[\\p{L}\\p{M}\\p{N}]+(?:['’\\-][\\p{L}\\p{M}\\p{N}]+)*", "gu");
  } catch {
    return null;
  }
})();

const unicodeLetterOrNumberPattern = (() => {
  try {
    return new RegExp("[\\p{L}\\p{N}]", "u");
  } catch {
    return null;
  }
})();

const unicodeMarkPattern = (() => {
  try {
    return new RegExp("\\p{M}", "u");
  } catch {
    return null;
  }
})();

function hasLetterOrNumber(value: string): boolean {
  if (unicodeLetterOrNumberPattern) return unicodeLetterOrNumberPattern.test(value);
  if (/[A-Za-z0-9]/.test(value)) return true;
  return Array.from(value).some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint >= 0x80 &&
      !(codePoint >= 0x2000 && codePoint <= 0x206f) &&
      !(codePoint >= 0x3000 && codePoint <= 0x303f);
  });
}

function isCombiningMark(character: string, codePoint: number): boolean {
  if (unicodeMarkPattern?.test(character)) return true;
  return (
    (codePoint >= 0x0300 && codePoint <= 0x036f) ||
    (codePoint >= 0x0483 && codePoint <= 0x0489) ||
    (codePoint >= 0x0591 && codePoint <= 0x05bd) ||
    codePoint === 0x05bf ||
    (codePoint >= 0x05c1 && codePoint <= 0x05c2) ||
    (codePoint >= 0x0610 && codePoint <= 0x061a) ||
    (codePoint >= 0x064b && codePoint <= 0x065f) ||
    codePoint === 0x0670 ||
    (codePoint >= 0x06d6 && codePoint <= 0x06ed) ||
    (codePoint >= 0x0900 && codePoint <= 0x0903) ||
    (codePoint >= 0x093a && codePoint <= 0x094f) ||
    (codePoint >= 0x1ab0 && codePoint <= 0x1aff) ||
    (codePoint >= 0x1dc0 && codePoint <= 0x1dff) ||
    (codePoint >= 0x20d0 && codePoint <= 0x20ff) ||
    (codePoint >= 0xfe20 && codePoint <= 0xfe2f)
  );
}

function getSegmenter(granularity: "word" | "sentence" | "grapheme", locale?: string): Intl.Segmenter | null {
  if (typeof Intl === "undefined" || typeof Intl.Segmenter === "undefined") return null;
  try {
    return new Intl.Segmenter(locale, { granularity });
  } catch {
    // Invalid or unsupported locale tags fall back to deterministic Unicode-aware segmentation.
    return null;
  }
}

/** Return Unicode-aware word tokens; punctuation and whitespace are excluded. */
export function segmentWords(text: string, locale?: string): string[] {
  const segmenter = getSegmenter("word", locale);
  if (segmenter) {
    return Array.from(segmenter.segment(text))
      .filter((part) => part.isWordLike)
      .map((part) => part.segment);
  }
  if (unicodeWordPattern) return text.match(unicodeWordPattern) ?? [];
  return text.split(/\s+/).filter(Boolean);
}

/** Return sentences without surrounding whitespace, using locale-aware boundaries when available. */
export function segmentSentences(text: string, locale?: string): string[] {
  const segmenter = getSegmenter("sentence", locale);
  const parts = segmenter
    ? Array.from(segmenter.segment(text), (part) => part.segment)
    : (text.match(/[^.!?…]+[.!?…]+[)"'’”\]]*|[^.!?…]+$/gu) ?? []);
  return parts.map((part) => part.trim()).filter(hasLetterOrNumber);
}

function fallbackSegmentCharacters(text: string): string[] {
  const result: string[] = [];
  let current = "";
  let regionalIndicatorCount = 0;

  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    const isRegionalIndicator = codePoint >= 0x1f1e6 && codePoint <= 0x1f1ff;
    const isCombining =
      isCombiningMark(character, codePoint) ||
      (codePoint >= 0x1f3fb && codePoint <= 0x1f3ff) ||
      codePoint === 0x20e3 ||
      (codePoint >= 0xe0020 && codePoint <= 0xe007f) ||
      codePoint === 0xfe0e ||
      codePoint === 0xfe0f;
    const isJoiner = character === "\u200d";

    if (!current) {
      current = character;
      regionalIndicatorCount = isRegionalIndicator ? 1 : 0;
      continue;
    }

    if (
      isCombining ||
      isJoiner ||
      current.endsWith("\u200d") ||
      (current === "\r" && character === "\n")
    ) {
      current += character;
      if (isRegionalIndicator) regionalIndicatorCount = 0;
      continue;
    }

    if (isRegionalIndicator && regionalIndicatorCount === 1) {
      current += character;
      regionalIndicatorCount = 0;
      result.push(current);
      current = "";
      continue;
    }

    result.push(current);
    current = character;
    regionalIndicatorCount = isRegionalIndicator ? 1 : 0;
  }

  if (current) result.push(current);
  return result;
}

/** Return user-perceived characters (grapheme clusters), not UTF-16 code units. */
export function segmentCharacters(text: string, locale?: string): string[] {
  const segmenter = getSegmenter("grapheme", locale);
  return segmenter
    ? Array.from(segmenter.segment(text), (part) => part.segment)
    : fallbackSegmentCharacters(text);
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
