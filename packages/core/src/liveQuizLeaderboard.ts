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
}

function safeDisplayName(value: string): string {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
  return cleaned || "Participant";
}

/**
 * Builds a privacy-safe leaderboard projection. Callers must pass only scores
 * the current room visibility policy allows the viewer to see; raw answers,
 * emails, account IDs and answer content are deliberately not accepted.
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
    };
  });

  const tieBreak = options.tieBreak ?? "score_only";
  normalized.sort((a, b) => {
    const scoreOrder = b.score - a.score;
    if (scoreOrder !== 0) return scoreOrder;
    if (tieBreak === "score_then_time" && a.durationMs != null && b.durationMs != null) {
      const timeOrder = a.durationMs - b.durationMs;
      if (timeOrder !== 0) return timeOrder;
    }
    return a.participantId.localeCompare(b.participantId);
  });

  let previousKey = "";
  let previousRank = 0;
  return normalized.slice(0, limit).map((record, index) => {
    const key = tieBreak === "score_then_time" && record.durationMs != null
      ? `${record.score}: ${record.durationMs}`
      : String(record.score);
    const rank = index > 0 && key === previousKey ? previousRank : index + 1;
    previousKey = key;
    previousRank = rank;
    return {
      participantId: record.participantId,
      displayName: record.displayName,
      rank,
      score: record.score,
      scorePossible: record.scorePossible,
      accuracyPercent: record.scorePossible > 0
        ? Math.round((record.score / record.scorePossible) * 1_000) / 10
        : 0,
      answeredCount: record.answeredCount,
      totalQuestions: record.totalQuestions,
    };
  });
}
