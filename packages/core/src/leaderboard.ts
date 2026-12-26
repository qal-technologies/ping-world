export type LeaderboardValue = string | number | boolean | null | undefined;
export type LeaderboardDirection = "asc" | "desc";
export type LeaderboardRankingMode = "dense" | "competition" | "ordinal";
export type LeaderboardNullPlacement = "first" | "last";

export interface LeaderboardCriterion<T> {
  /** Stable metric identifier, useful for diagnostics and UI configuration. */
  key: string;
  value: (record: T) => LeaderboardValue;
  direction?: LeaderboardDirection;
  nulls?: LeaderboardNullPlacement;
  /** Supply a deterministic comparator for domain-specific metric values. */
  compare?: (left: Exclude<LeaderboardValue, null | undefined>, right: Exclude<LeaderboardValue, null | undefined>) => number;
}

export interface LeaderboardOptions<T> {
  id: (record: T) => string;
  criteria: readonly LeaderboardCriterion<T>[];
  rankingMode?: LeaderboardRankingMode;
  /** Ranks restart inside each group; group keys are sorted ascending. */
  groupBy?: (record: T) => string | number | null | undefined;
  offset?: number;
  limit?: number;
  /** Include the remainder of the tie group crossing the requested limit. */
  includeTiesAtLimit?: boolean;
  /** Maximum input size; protects callers from unbounded in-memory ranking. */
  maxRecords?: number;
}

export interface LeaderboardEntry<T> {
  id: string;
  record: T;
  rank: number;
  /** 1-based position in the globally ordered result, distinct from rank. */
  position: number;
  groupKey: string | number | null;
}

export interface LeaderboardResult<T> {
  entries: LeaderboardEntry<T>[];
  totalCount: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  rankingMode: LeaderboardRankingMode;
}

function comparePrimitive(
  left: Exclude<LeaderboardValue, null | undefined>,
  right: Exclude<LeaderboardValue, null | undefined>,
): number {
  if (typeof left !== typeof right) {
    throw new TypeError("Leaderboard metric values must use a consistent type.");
  }
  if (typeof left === "number" && typeof right === "number") {
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      throw new RangeError("Leaderboard numeric metrics must be finite.");
    }
    return left - right;
  }
  if (typeof left === "boolean" && typeof right === "boolean") {
    return Number(left) - Number(right);
  }
  return String(left).localeCompare(String(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function compareGroupKey(
  left: string | number | null,
  right: string | number | null,
): number {
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right), undefined, { numeric: true });
}

function compareMetric<T>(
  left: T,
  right: T,
  criterion: LeaderboardCriterion<T>,
): number {
  const a = criterion.value(left);
  const b = criterion.value(right);
  const aMissing = a == null;
  const bMissing = b == null;
  if (aMissing || bMissing) {
    if (aMissing && bMissing) return 0;
    const missingOrder = criterion.nulls === "first" ? -1 : 1;
    return aMissing ? missingOrder : -missingOrder;
  }
  const compared = criterion.compare
    ? criterion.compare(a, b)
    : comparePrimitive(a, b);
  if (!Number.isFinite(compared)) {
    throw new RangeError(`Leaderboard comparator "${criterion.key}" returned a non-finite value.`);
  }
  return (criterion.direction === "asc" ? 1 : -1) * Math.sign(compared);
}

function compareByCriteria<T>(
  left: T,
  right: T,
  criteria: readonly LeaderboardCriterion<T>[],
): number {
  for (const criterion of criteria) {
    const result = compareMetric(left, right, criterion);
    if (result !== 0) return result;
  }
  return 0;
}

/** General-purpose, deterministic leaderboard builder with configurable ranking semantics. */
export function buildLeaderboard<T>(
  records: readonly T[],
  options: LeaderboardOptions<T>,
): LeaderboardResult<T> {
  const maxRecords = options.maxRecords ?? 10_000;
  const offset = options.offset ?? 0;
  const limit = options.limit ?? 100;
  const rankingMode = options.rankingMode ?? "dense";
  if (!Array.isArray(records) || records.length > maxRecords) {
    throw new RangeError(`Leaderboard input cannot exceed ${maxRecords} records.`);
  }
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 100_000) {
    throw new RangeError("Leaderboard maxRecords must be between 1 and 100000.");
  }
  if (!Number.isInteger(offset) || offset < 0 || offset > maxRecords) {
    throw new RangeError("Leaderboard offset is outside the supported range.");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 1_000) {
    throw new RangeError("Leaderboard limit must be between 1 and 1000.");
  }
  if (!options.criteria.length) {
    throw new TypeError("At least one leaderboard criterion is required.");
  }
  if (!["dense", "competition", "ordinal"].includes(rankingMode)) {
    throw new TypeError("Unsupported leaderboard ranking mode.");
  }
  const criterionKeys = new Set<string>();
  for (const criterion of options.criteria) {
    if (!criterion.key.trim() || criterionKeys.has(criterion.key)) {
      throw new TypeError("Leaderboard criterion keys must be present and unique.");
    }
    criterionKeys.add(criterion.key);
    if (criterion.direction && !["asc", "desc"].includes(criterion.direction)) {
      throw new TypeError(`Invalid direction for leaderboard criterion "${criterion.key}".`);
    }
  }

  const ids = new Set<string>();
  const rows = records.map((record) => {
    const id = options.id(record);
    if (typeof id !== "string" || !id.trim() || ids.has(id)) {
      throw new TypeError("Leaderboard record IDs must be present and unique.");
    }
    ids.add(id);
    const rawGroup = options.groupBy?.(record);
    if (rawGroup != null && typeof rawGroup !== "string" && typeof rawGroup !== "number") {
      throw new TypeError("Leaderboard group keys must be strings, numbers or null.");
    }
    if (typeof rawGroup === "number" && !Number.isFinite(rawGroup)) {
      throw new RangeError("Leaderboard numeric group keys must be finite.");
    }
    return { id, record, groupKey: rawGroup ?? null };
  });

  rows.sort((a, b) =>
    compareGroupKey(a.groupKey, b.groupKey) ||
    compareByCriteria(a.record, b.record, options.criteria) ||
    a.id.localeCompare(b.id),
  );

  const ranked: LeaderboardEntry<T>[] = [];
  let previousGroup: string | number | null | undefined;
  let previousRecord: T | undefined;
  let currentRank = 0;
  let groupPosition = 0;
  rows.forEach((row, index) => {
    const newGroup = index === 0 || row.groupKey !== previousGroup;
    if (newGroup) {
      currentRank = 0;
      groupPosition = 0;
      previousRecord = undefined;
    }
    groupPosition += 1;
    const tied = !newGroup && previousRecord !== undefined &&
      compareByCriteria(previousRecord, row.record, options.criteria) === 0;
    if (rankingMode === "ordinal") currentRank = groupPosition;
    else if (!tied) currentRank = rankingMode === "dense" ? currentRank + 1 : groupPosition;
    ranked.push({
      id: row.id,
      record: row.record,
      rank: currentRank,
      position: index + 1,
      groupKey: row.groupKey,
    });
    previousGroup = row.groupKey;
    previousRecord = row.record;
  });

  const start = Math.min(offset, ranked.length);
  let end = Math.min(start + limit, ranked.length);
  if (options.includeTiesAtLimit && end > start && end < ranked.length) {
    const boundary = ranked[end - 1];
    while (
      end < ranked.length &&
      ranked[end].groupKey === boundary.groupKey &&
      ranked[end].rank === boundary.rank
    ) end += 1;
  }
  return {
    entries: ranked.slice(start, end),
    totalCount: ranked.length,
    offset: start,
    limit,
    hasMore: end < ranked.length,
    rankingMode,
  };
}
