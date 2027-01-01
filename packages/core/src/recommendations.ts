export type RecommendationPlatform = "web" | "desktop" | "mobile";
export type RecommendationAvailability = "available" | "beta" | "planned" | "unavailable";

export interface RecommendableTool {
  id: string;
  title: string;
  description: string;
  category: string;
  tag: string;
  keywords?: readonly string[];
  relatedToolIds?: readonly string[];
  platforms: Readonly<Record<RecommendationPlatform, RecommendationAvailability>>;
}

export interface RecommendationOptions {
  currentToolId: string;
  platform: RecommendationPlatform;
  limit?: number;
  includeBeta?: boolean;
}

export interface ToolRecommendation<T extends RecommendableTool = RecommendableTool> {
  tool: T;
  score: number;
  reasons: readonly ("curated" | "category" | "tag" | "keyword")[];
}

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in",
  "into", "is", "it", "of", "on", "or", "that", "the", "this", "to", "with",
  "your", "you", "tool", "tools", "create", "make", "use", "using",
]);

function tokens(value: string): Set<string> {
  return new Set(
    (value.normalize("NFKD").toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])
      .filter((token) => !STOP_WORDS.has(token)),
  );
}

/**
 * Produces deterministic, platform-aware recommendations from shared catalogue data.
 * No tracking or personal data is required. Curated relationships win, then category,
 * tag and keyword similarity. Unavailable tools are never suggested as usable actions.
 */
export function recommendRelatedTools<T extends RecommendableTool>(
  catalogue: readonly T[],
  options: RecommendationOptions,
): ToolRecommendation<T>[] {
  const current = catalogue.find((tool) => tool.id === options.currentToolId);
  if (!current || options.limit === 0) return [];

  const limit = Math.max(0, Math.min(12, Math.floor(options.limit ?? 4)));
  if (limit === 0) return [];

  const currentKeywords = new Set([
    ...tokens(current.title),
    ...tokens(current.description),
    ...tokens(current.tag),
    ...(current.keywords ?? []).flatMap((keyword) => [...tokens(keyword)]),
  ]);
  const relatedIds = new Set(current.relatedToolIds ?? []);
  const results: Array<ToolRecommendation<T> & { index: number }> = [];

  catalogue.forEach((candidate, index) => {
    if (candidate.id === current.id) return;
    const availability = candidate.platforms[options.platform];
    if (availability !== "available" && !(options.includeBeta && availability === "beta")) return;

    const reasons: Array<"curated" | "category" | "tag" | "keyword"> = [];
    let score = 0;

    if (relatedIds.has(candidate.id) || candidate.relatedToolIds?.includes(current.id)) {
      score += 100;
      reasons.push("curated");
    }
    if (candidate.category === current.category) {
      score += 24;
      reasons.push("category");
    }
    if (candidate.tag.toLowerCase() === current.tag.toLowerCase()) {
      score += 18;
      reasons.push("tag");
    }

    const candidateKeywords = new Set([
      ...tokens(candidate.title),
      ...tokens(candidate.description),
      ...tokens(candidate.tag),
      ...(candidate.keywords ?? []).flatMap((keyword) => [...tokens(keyword)]),
    ]);
    let overlap = 0;
    for (const keyword of candidateKeywords) {
      if (currentKeywords.has(keyword)) overlap += 1;
    }
    if (overlap > 0) {
      score += Math.min(20, overlap * 4);
      reasons.push("keyword");
    }

    if (score > 0) results.push({ tool: candidate, score, reasons, index });
  });

  return results
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({ tool, score, reasons }) => ({ tool, score, reasons }));
}
