import { rankItems } from "./ranking";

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
  score: number;
  scorePossible: number;
  accuracyPercent: number;
  answeredCount: number;
  totalQuestions: number;
}

export interface LiveQuizLeaderboardOptions {
  tieBreak?: LiveQuizRankingTieBreak;
  limit?: number;
  /** Quiz defaults to dense ranking: 1, 1, 2. */
  tieMode?: "dense" | "competition" | "ordinal";
}

function safeDisplayName(value: string): string {
  const cleaned = value.replace(/[\\u0000-\\u001f\\u007f]/g, "").trim().slice(0, 60);
  return cleaned || "Participant";
}

/**
 * Quiz-specific privacy-safe projection built on the general ranking library.
 * Only scores and progress are accepted; answer content and contact details
 * are intentionally excluded from this interface.
 */
export function buildLiveQuizLeaderboard(
  records: readonly LiveQuizScoreRecord[],
  options: LiveQuizLeaderboardOptions = {},
): LiveQuizLeaderboardEntry[] {
  const limit = options.limit ?? 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new RangeError("Leaderboard limit must be between 1 and 500.");
  }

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
      participantId: record.participantId,
      displayName: safeDisplayName(record.displayName),
      score: record.score,
      scorePossible: record.scorePossible,
      answeredCount: record.answeredCount,
      totalQuestions: record.totalQuestions,
      durationMs: record.durationMs ?? null,
    };
  });

  const speedTieBreakGroups = new Map<number, boolean>();
  for (const record of normalized) {
    speedTieBreakGroups.set(
      record.score,
      (speedTieBreakGroups.get(record.score) ?? true) && record.durationMs !== null,
    );
  }

  const ranked = rankItems(normalized, {
    criteria: [
      { id: "score", select: (record) => record.score, direction: "desc" },
      {
        id: "duration",
        select: (record) => speedTieBreakGroups.get(record.score) ? record.durationMs : null,
        direction: "asc",
        nulls: "last",
      },
    ],
    tieMode: options.tieMode ?? "dense",
    stableKey: (record) => record.participantId,
    limit,
  });

  return ranked.map(({ item, rank }) => ({
    participantId: item.participantId,
    displayName: item.displayName,
    rank,
    score: item.score,
    scorePossible: item.scorePossible,
    accuracyPercent: item.scorePossible > 0
      ? Math.round((item.score / item.scorePossible) * 1_000) / 10
      : 0,
    answeredCount: item.answeredCount,
    totalQuestions: item.totalQuestions,
  }));
}
