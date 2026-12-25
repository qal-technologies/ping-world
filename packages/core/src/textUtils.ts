function segmentGraphemes(value: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value), (part) => part.segment);
  }
  return Array.from(value);
}

/** Normalize line endings and collapse horizontal whitespace without merging paragraphs. */
export function normalizeTextWhitespace(value: string): string {
  return value.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[\t\f\v ]+/g, " ").trim()).join("\n").trim();
}

/** Truncate by user-perceived grapheme clusters so emoji and combined characters stay intact. */
export function truncateText(value: string, maximumLength: number, suffix = "…"): string {
  if (!Number.isInteger(maximumLength) || maximumLength < 0) {
    throw new RangeError("maximumLength must be a non-negative integer.");
  }
  const graphemes = segmentGraphemes(value);
  if (graphemes.length <= maximumLength) return value;
  if (maximumLength === 0) return "";
  const ending = segmentGraphemes(suffix).slice(0, maximumLength);
  return graphemes.slice(0, maximumLength - ending.length).join("").trimEnd() + ending.join("");
}

/** Create a URL-friendly slug while retaining letters from non-Latin scripts. */
export function slugifyText(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Split long text into bounded grapheme-safe chunks, preferring whitespace boundaries. */
export function splitTextIntoChunks(value: string, maximumChunkLength: number): string[] {
  if (!Number.isInteger(maximumChunkLength) || maximumChunkLength < 1) {
    throw new RangeError("maximumChunkLength must be a positive integer.");
  }
  const chunks: string[] = [];
  let remaining = segmentGraphemes(value);
  while (remaining.length > maximumChunkLength) {
    let splitAt = maximumChunkLength;
    for (let index = maximumChunkLength; index > 0; index -= 1) {
      if (/\s/u.test(remaining[index - 1])) {
        splitAt = index - 1;
        break;
      }
    }
    if (splitAt === 0) splitAt = maximumChunkLength;
    const chunk = remaining.slice(0, splitAt).join("").trimEnd();
    if (chunk) chunks.push(chunk);
    remaining = remaining.slice(splitAt);
    while (remaining.length && /^\s+$/u.test(remaining[0])) remaining.shift();
  }
  const finalChunk = remaining.join("");
  if (finalChunk) chunks.push(finalChunk);
  return chunks;
}

export function countOccurrences(value: string, search: string, caseSensitive = true): number {
  if (!search) return 0;
  const source = caseSensitive ? value : value.toLocaleLowerCase();
  const needle = caseSensitive ? search : search.toLocaleLowerCase();
  let count = 0;
  let offset = 0;
  while ((offset = source.indexOf(needle, offset)) !== -1) {
    count += 1;
    offset += needle.length;
  }
  return count;
}
