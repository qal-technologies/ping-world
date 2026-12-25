/** Normalize line endings and collapse horizontal whitespace without merging paragraphs. */
export function normalizeTextWhitespace(value: string): string {
  return value.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[\t\f\v ]+/g, " ").trim()).join("\n").trim();
}

export function truncateText(value: string, maximumLength: number, suffix = "…"): string {
  if (!Number.isInteger(maximumLength) || maximumLength < 0) {
    throw new RangeError("maximumLength must be a non-negative integer.");
  }
  if (value.length <= maximumLength) return value;
  if (maximumLength === 0) return "";
  const ending = suffix.slice(0, maximumLength);
  return value.slice(0, maximumLength - ending.length).trimEnd() + ending;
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

/** Split long text into bounded chunks, preferring whitespace boundaries. */
export function splitTextIntoChunks(value: string, maximumChunkLength: number): string[] {
  if (!Number.isInteger(maximumChunkLength) || maximumChunkLength < 1) {
    throw new RangeError("maximumChunkLength must be a positive integer.");
  }
  const chunks: string[] = [];
  let remaining = value;
  while (remaining.length > maximumChunkLength) {
    let splitAt = remaining.lastIndexOf(" ", maximumChunkLength);
    if (splitAt <= 0) splitAt = maximumChunkLength;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).trimStart();
  }
  if (remaining.length) chunks.push(remaining);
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
