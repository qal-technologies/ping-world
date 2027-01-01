import { rankItems, type RankingTieMode } from "./ranking.js";

export type LiveQuizRankingTieBreak = "score_only" | "score_then_time";

export interface LiveQuizScoreRecord {
  participantId: string;
  displayName: string;
  score: number;
  scorePossible: number;
  answeredCount: number;
  totalQuestions: number;
  /** Total active attempt duration in milliseconds; used only as an optional tie-break. */
  durationMs?: number | null;
}

export interface LiveQuizLeaderboardEntry {
  participantId: string;
  displayName: string;
  rank: number;
  /** Physical 1-based row, not the displayed rank. */
  position: number;
  tiePosition: number;
  tieCount: number;
  score: number;
  scorePossible: number;
  accuracyPercent: number;
  answeredCount: number;
  totalQuestions: number;
  groupKey?: string | number | null;
}

export interface LiveQuizLeaderboardOptions {
  tieBreak?: LiveQuizRankingTieBreak;
  rankingMode?: RankingTieMode;
  limit?: number;
  offset?: number;
  groupBy?: (record: LiveQuizScoreRecord) => string | number | null | undefined;
  includeTiesAtLimit?: boolean;
}

function safeDisplayName(value: string): string {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
  return cleaned || "Participant";
}

/**
 * Quiz-specific, privacy-safe projection built on the generic ranking library.
 * Only public scoring fields are accepted; raw answers and contact details are
 * deliberately excluded from this input contract.
 */
export function buildLiveQuizLeaderboard(
  records: readonly LiveQuizScoreRecord[],
  options: LiveQuizLeaderboardOptions = {},
): LiveQuizLeaderboardEntry[] {
  const limit = options.limit ?? 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new RangeError("Leaderboard limit must be between 1 and 500.");
  const seen = new Set<string>();
  const normalized = records.map((record) => {
    if (!record.participantId || seen.has(record.participantId)) {
      throw new TypeError("Leaderboard participant IDs must be present and unique.");
    }
    seen.add(record.participantId);
    if (
      !Number.isFinite(record.score) ||
      !Number.isFinite(record.scorePossible) ||
      record.score < 0 ||
      record.scorePossible < record.score ||
      !Number.isInteger(record.answeredCount) ||
      !Number.isInteger(record.totalQuestions) ||
      record.answeredCount < 0 ||
      record.totalQuestions < record.answeredCount
    ) {
      throw new RangeError("Leaderboard score and progress values are invalid.");
    }
    const durationMs = record.durationMs;
    if (durationMs != null && (!Number.isFinite(durationMs) || durationMs < 0)) {
      throw new RangeError("Leaderboard duration must be a non-negative number.");
    }
    return {
      participantId: record.participantId,
      displayName: safeDisplayName(record.displayName),
      score: record.score,
      scorePossible: record.scorePossible,
      answeredCount: record.answeredCount,
      totalQuestions: record.totalQuestions,
      durationMs: durationMs ?? null,
      groupKey: options.groupBy?.(record) ?? null,
    };
  });

  const tieBreak = options.tieBreak ?? "score_only";
  // A partial timing dataset must not let the known durations reorder only
  // some people in an otherwise tied score group.
  const scoreGroupKey = (record: typeof normalized[number]) =>
    JSON.stringify([typeof record.groupKey, record.groupKey, record.score]);
  const completeDurationByScore = new Map<string, boolean>();
  for (const record of normalized) {
    const key = scoreGroupKey(record);
    const previous = completeDurationByScore.get(key) ?? true;
    completeDurationByScore.set(key, previous && record.durationMs !== null);
  }
  const rankedInput = normalized.map((record) => ({
    ...record,
    rankingDuration: tieBreak === "score_then_time" &&
      completeDurationByScore.get(scoreGroupKey(record))
      ? record.durationMs
      : null,
  }));

  const criteria = [
    { id: "score", select: (record: typeof rankedInput[number]) => record.score, direction: "desc" as const },
    ...(tieBreak === "score_then_time"
      ? [{ id: "duration", select: (record: typeof rankedInput[number]) => record.rankingDuration, direction: "asc" as const }]
      : []),
  ];
  const ranked = rankItems(rankedInput, {
    criteria,
    tieMode: options.rankingMode ?? "dense",
    stableKey: (record) => record.participantId,
    limit,
    maxResults: 500,
    offset: options.offset ?? 0,
    groupBy: options.groupBy ? (record) => record.groupKey : undefined,
    includeTiesAtLimit: options.includeTiesAtLimit,
  });

  return ranked.map(({ item, rank, position, tiePosition, tieCount, groupKey }) => ({
    participantId: item.participantId,
    displayName: item.displayName,
    rank,
    position,
    tiePosition,
    tieCount,
    score: item.score,
    scorePossible: item.scorePossible,
    accuracyPercent: item.scorePossible > 0
      ? Math.round((item.score / item.scorePossible) * 1_000) / 10
      : 0,
    answeredCount: item.answeredCount,
    totalQuestions: item.totalQuestions,
    ...(options.groupBy ? { groupKey } : {}),
  }));
}
