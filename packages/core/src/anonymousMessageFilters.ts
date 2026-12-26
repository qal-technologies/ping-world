export const MAX_ANONYMOUS_FILTER_WORDS = 40;
export const MAX_ANONYMOUS_FILTER_WORD_LENGTH = 48;

export function normalizeAnonymousMessageFilter(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const normalized = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== "string") continue;
    const word = raw.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
    if (!word || word.length > MAX_ANONYMOUS_FILTER_WORD_LENGTH) continue;
    if (/[\u0000-\u001f\u007f]/.test(word)) continue;
    normalized.add(word);
    if (normalized.size >= MAX_ANONYMOUS_FILTER_WORDS) break;
  }
  return [...normalized];
}

/** Check custom inbox filters without exposing the blocked terms to senders. */
export function matchesAnonymousMessageFilter(
  content: unknown,
  filters: unknown,
): boolean {
  if (typeof content !== "string" || !content.trim()) return false;
  const normalizedContent = content.normalize("NFKC").toLowerCase();
  const words = normalizeAnonymousMessageFilter(filters);
  return words.some((word) => {
    if (word.includes(" ")) return normalizedContent.includes(word);
    let index = normalizedContent.indexOf(word);
    while (index !== -1) {
      const before = index > 0 ? normalizedContent[index - 1] : "";
      const afterIndex = index + word.length;
      const after = afterIndex < normalizedContent.length
        ? normalizedContent[afterIndex]
        : "";
      const isWordCharacter = (character: string) =>
        character.length > 0 && /[\p{L}\p{N}]/u.test(character);
      if (!isWordCharacter(before) && !isWordCharacter(after)) return true;
      index = normalizedContent.indexOf(word, index + 1);
    }
    return false;
  });
}
