import { rankItems } from "./ranking";

export type LiveQuizRankingTieBreak = "score_only" | "score_then_time";

export interface LiveQuizScoreRecord {
  participantId: string;
  displayName: string;
  score: number;
  scorePossible: number;
  answeredCount: number;
  totalQuestions: number;
  durationMs?: number | null;
}

export interface LiveQuizLeaderboardEntry {
  participantId: string;
  displayName: string;
  rank: number;
  position: number;
  tied: boolean;
  tieCount: number;
  percentile: number;
  score: number;
  scorePossible: number;
  accuracyPercent: number;
  answeredCount: number;
  totalQuestions: number;
  group?: string | number | null;
}

export interface LiveQuizLeaderboardOptions {
  tieBreak?: LiveQuizRankingTieBreak;
  rankingMethod?: "dense" | "competition" | "ordinal";
  limit?: number;
  offset?: number;
  groupBy?: (record: LiveQuizScoreRecord) => string | number | null | undefined;
}

function safeDisplayName(value: string): string {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
  return cleaned || "Participant";
}

/**
 * Privacy-safe Quiz projection over the reusable ranking engine.
 * Enforce room visibility and participant authorization before passing records.
 */
export function buildLiveQuizLeaderboard(
  records: readonly LiveQuizScoreRecord[],
  options: LiveQuizLeaderboardOptions = {},
): LiveQuizLeaderboardEntry[] {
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
    if (record.durationMs != null && (!Number.isFinite(record.durationMs) || record.durationMs < 0)) {
      throw new RangeError("Leaderboard duration must be a non-negative number.");
    }
    return {
      ...record,
      displayName: safeDisplayName(record.displayName),
      _rankDuration: record.durationMs ?? null as number | null,
    };
  });

  if (options.tieBreak === "score_then_time") {
    const groups = new Map<number, { count: number; timed: number }>();
    for (const record of normalized) {
      const group = groups.get(record.score) ?? { count: 0, timed: 0 };
      group.count += 1;
      if (record.durationMs != null) group.timed += 1;
      groups.set(record.score, group);
    }
    for (const record of normalized) {
      const group = groups.get(record.score)!;
      if (group.count !== group.timed) record._rankDuration = null;
    }
  }

  const criteria = [
    { id: "score", select: (record: typeof normalized[number]) => record.score, direction: "desc" as const },
    ...(options.tieBreak === "score_then_time"
      ? [{ id: "duration", select: (record: typeof normalized[number]) => record._rankDuration, direction: "asc" as const, nulls: "last" as const }]
      : []),
  ];
  const ranked = rankItems(normalized, {
    criteria,
    tieMode: options.rankingMethod ?? "dense",
    stableKey: (record) => record.participantId,
    offset: options.offset ?? 0,
    limit: options.limit ?? 100,
  });

  return ranked.map(({ item, rank, position, tiePosition, tieCount }) => ({
    participantId: item.participantId,
    displayName: item.displayName,
    rank,
    position,
    tied: tieCount > 1,
    tieCount,
    percentile: normalized.length <= 1
      ? 100
      : Math.round(((normalized.length - position) / (normalized.length - 1)) * 10_000) / 100,
    score: item.score,
    scorePossible: item.scorePossible,
    accuracyPercent: item.scorePossible > 0
      ? Math.round((item.score / item.scorePossible) * 1_000) / 10
      : 0,
    answeredCount: item.answeredCount,
    totalQuestions: item.totalQuestions,
    ...(options.groupBy ? { group: options.groupBy(item) ?? null } : {}),
  }));
}
