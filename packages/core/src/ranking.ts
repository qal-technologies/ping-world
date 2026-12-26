/**
 * Framework-agnostic ranking primitives for leaderboards, tournaments,
 * analytics, scoreboards and other ordered collections.
 */
export type RankingValue = string | number | boolean | Date | null | undefined;
export type RankingDirection = "asc" | "desc";
export type RankingTieMode = "dense" | "competition" | "ordinal";
export type RankingNullPlacement = "first" | "last";

export interface RankingCriterion<T> {
  /** Stable name used in result metadata and diagnostics. */
  id: string;
  /** Extract a comparable value. Return null/undefined for an unranked value. */
  select: (item: T) => RankingValue;
  direction?: RankingDirection;
  nulls?: RankingNullPlacement;
  /** Optional tolerance for numeric equality (e.g. floating-point scores). */
  tolerance?: number;
  /** Must be deterministic and transitive. Return negative/zero/positive. */
  compare?: (left: RankingValue, right: RankingValue) => number;
}

export interface RankingOptions<T> {
  criteria: readonly RankingCriterion<T>[];
  tieMode?: RankingTieMode;
  /** Stable final ordering only; it does not create a ranking tie-break. */
  stableKey?: (item: T) => string | number;
  offset?: number;
  limit?: number;
  maxResults?: number;
  /** Optional partitioning; ranks restart inside each group. */
  groupBy?: (item: T) => string | number | null | undefined;
  /** Include the remainder of the tie group crossing the page boundary. */
  includeTiesAtLimit?: boolean;
  /** Bound the in-memory input before sorting. */
  maxItems?: number;
}

export interface RankedItem<T> {
  item: T;
  rank: number;
  /** Unique one-based position in the sorted list. */
  position: number;
  /** One-based position inside the tie group. */
  tiePosition: number;
  tieCount: number;
  /** Zero-based tie group identifier. */
  groupIndex: number;
  groupKey: string | number | null;
}

function validateValue(value: RankingValue, criterionId: string): void {
  if (
    value instanceof Date ? !Number.isFinite(value.getTime())
      : typeof value === "number" ? !Number.isFinite(value)
        : !["string", "boolean", "undefined"].includes(typeof value) && value !== null
  ) {
    throw new TypeError(`Ranking criterion "${criterionId}" returned an unsupported value.`);
  }
}

function compareValues<T>(
  left: RankingValue,
  right: RankingValue,
  criterion: RankingCriterion<T>,
): number {
  const leftNull = left === null || left === undefined;
  const rightNull = right === null || right === undefined;
  if (leftNull || rightNull) {
    if (leftNull && rightNull) return 0;
    const nulls = criterion.nulls ?? "last";
    return leftNull
      ? (nulls === "first" ? -1 : 1)
      : (nulls === "first" ? 1 : -1);
  }

  let result: number;
  if (criterion.compare) {
    result = criterion.compare(left, right);
  } else if (left instanceof Date && right instanceof Date) {
    result = left.getTime() - right.getTime();
  } else if (typeof left === "number" && typeof right === "number") {
    const tolerance = criterion.tolerance ?? 0;
    // Bucket values before sorting so tolerance equality remains transitive.
    result = tolerance > 0
      ? Math.round(left / tolerance) - Math.round(right / tolerance)
      : left - right;
  } else if (typeof left === "string" && typeof right === "string") {
    result = left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
  } else if (typeof left === "boolean" && typeof right === "boolean") {
    result = Number(left) - Number(right);
  } else {
    throw new TypeError(`Ranking criterion "${criterion.id}" contains mixed value types.`);
  }
  if (!Number.isFinite(result)) {
    throw new TypeError(`Ranking criterion "${criterion.id}" returned an invalid comparison.`);
  }
  return result === 0 ? 0 : result < 0 ? -1 : 1;
}

function compareItems<T>(
  left: T,
  right: T,
  leftValues: readonly RankingValue[],
  rightValues: readonly RankingValue[],
  criteria: readonly RankingCriterion<T>[],
): number {
  for (let index = 0; index < criteria.length; index += 1) {
    const criterion = criteria[index];
    const leftValue = leftValues[index];
    const rightValue = rightValues[index];
    const compared = compareValues(leftValue, rightValue, criterion);
    if (compared !== 0) {
      const hasNull = leftValue == null || rightValue == null;
      return hasNull || criterion.direction === "asc" ? compared : -compared;
    }
  }
  return 0;
}

function compareStableKeys(left: string | number, right: string | number): number {
  return typeof left === "number"
    ? left - (right as number)
    : left.localeCompare(right as string, undefined, { numeric: true });
}

/**
 * Ranks a collection using one or more ordered criteria.
 *
 * Dense ranking is the default: 1, 1, 2. Competition ranking gives 1, 1, 3;
 * ordinal ranking gives every item a unique rank. Stable keys only order tied
 * rows visually and never affect their rank.
 */
export function rankItems<T>(
  items: readonly T[],
  options: RankingOptions<T>,
): RankedItem<T>[] {
  const criteria = options.criteria;
  const maxItems = options.maxItems ?? 10_000;
  if (!Number.isInteger(maxItems) || maxItems < 1 || maxItems > 100_000) {
    throw new RangeError("Ranking maxItems must be between 1 and 100000.");
  }
  if (items.length > maxItems) {
    throw new RangeError(`Ranking input cannot exceed ${maxItems} items.`);
  }
  if (!criteria.length) throw new RangeError("At least one ranking criterion is required.");
  const ids = new Set<string>();
  for (const criterion of criteria) {
    if (!criterion.id || ids.has(criterion.id) || typeof criterion.select !== "function") {
      throw new TypeError("Ranking criteria must have unique IDs and selector functions.");
    }
    ids.add(criterion.id);
    if (criterion.tolerance !== undefined && (!Number.isFinite(criterion.tolerance) || criterion.tolerance < 0)) {
      throw new RangeError("Ranking tolerance must be a non-negative finite number.");
    }
  }

  const offset = options.offset ?? 0;
  const limit = options.limit ?? 100;
  const maxResults = options.maxResults ?? 5_000;
  if (!Number.isInteger(offset) || offset < 0) throw new RangeError("Ranking offset must be a non-negative integer.");
  if (!Number.isInteger(limit) || limit < 1 || limit > maxResults || limit > 5_000) {
    throw new RangeError("Ranking limit must be between 1 and the configured maximum (up to 5000).");
  }
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 5_000) {
    throw new RangeError("Ranking maximum results must be between 1 and 5000.");
  }
  const tieMode = options.tieMode ?? "dense";
  if (!["dense", "competition", "ordinal"].includes(tieMode)) {
    throw new TypeError("Unsupported ranking tie mode.");
  }

  const rows = items.map((item, originalIndex) => {
    const values = criteria.map((criterion) => {
      const value = criterion.select(item);
      validateValue(value, criterion.id);
      return value;
    });
    const groupKey = options.groupBy?.(item) ?? null;
    if (groupKey !== null && typeof groupKey !== "string" && typeof groupKey !== "number") {
      throw new TypeError("Ranking group keys must be strings, numbers or null.");
    }
    if (typeof groupKey === "number" && !Number.isFinite(groupKey)) {
      throw new TypeError("Ranking numeric group keys must be finite.");
    }
    const stable = options.stableKey?.(item);
    if (stable !== undefined && typeof stable !== "string" &&
        (typeof stable !== "number" || !Number.isFinite(stable))) {
      throw new TypeError("Ranking stable keys must be strings or finite numbers.");
    }
    return { item, values, originalIndex, groupKey, stable };
  });
  if (options.stableKey && rows.some((row) => row.stable === undefined)) {
    throw new TypeError("Ranking stable keys must be provided for every item.");
  }
  const stableTypes = new Set(rows.map((row) => typeof row.stable).filter((type) => type !== "undefined"));
  if (stableTypes.size > 1) {
    throw new TypeError("Ranking stable keys must consistently return strings or numbers.");
  }

  const compareGroups = (left: string | number | null, right: string | number | null) => {
    if (left === right) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    if (typeof left === "number" && typeof right === "number") return left - right;
    return String(left).localeCompare(String(right), undefined, { numeric: true });
  };

  rows.sort((left, right) =>
    compareGroups(left.groupKey, right.groupKey) ||
    compareItems(left.item, right.item, left.values, right.values, criteria) ||
    (left.stable === undefined || right.stable === undefined
      ? 0
      : compareStableKeys(left.stable, right.stable)) ||
    left.originalIndex - right.originalIndex
  );

  const ranked: RankedItem<T>[] = [];
  let groupIndex = -1;
  let previousValues: readonly RankingValue[] | null = null;
  let rank = 0;
  let tiePosition = 0;
  let tieCount = 0;
  let previousGroupKey: string | number | null | undefined;
  let groupPosition = 0;

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const newGroup = index === 0 || row.groupKey !== previousGroupKey;
    if (newGroup) {
      groupIndex = -1;
      previousValues = null;
      rank = 0;
      groupPosition = 0;
    }
    groupPosition += 1;
    const tied = !newGroup && previousValues !== null &&
      criteria.every((criterion, criterionIndex) =>
        compareValues(previousValues![criterionIndex], row.values[criterionIndex], criterion) === 0
      );
    if (!tied) {
      groupIndex += 1;
      tiePosition = 1;
      tieCount = 1;
      rank = tieMode === "ordinal"
        ? groupPosition
        : tieMode === "competition"
          ? groupPosition
          : groupIndex + 1;
      // Count group members in one pass so each row carries useful tie metadata.
      while (
        index + tieCount < rows.length &&
        rows[index + tieCount].groupKey === row.groupKey &&
        criteria.every((criterion, criterionIndex) =>
          compareValues(row.values[criterionIndex], rows[index + tieCount].values[criterionIndex], criterion) === 0
        )
      ) tieCount += 1;
    } else {
      tiePosition += 1;
      if (tieMode === "ordinal") rank = groupPosition;
    }
    ranked.push({
      item: row.item,
      rank,
      position: index + 1,
      tiePosition,
      tieCount,
      groupIndex,
      groupKey: row.groupKey,
    });
    previousValues = row.values;
    previousGroupKey = row.groupKey;
  }

  let end = Math.min(offset + limit, ranked.length);
  if (options.includeTiesAtLimit && end > offset && end < ranked.length) {
    const boundary = ranked[end - 1];
    while (
      end < ranked.length &&
      ranked[end].groupKey === boundary.groupKey &&
      ranked[end].groupIndex === boundary.groupIndex
    ) end += 1;
  }
  return ranked.slice(offset, end);
}
