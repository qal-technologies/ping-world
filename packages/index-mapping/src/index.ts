/**
 * Generic source/display index mapping for grouped and categorized collections.
 *
 * The engine deliberately separates canonical storage positions from logical
 * presentation positions. Consumers can regroup, filter or reorder presentation
 * units without using a display index to mutate the wrong source item.
 *
 * No framework, browser or platform dependencies.
 */

export type IndexMappingKey = string | number;

export interface IndexMappingOptions<T, TItemKey extends IndexMappingKey = string, TGroupKey extends IndexMappingKey = string> {
  /** Stable identity for each item. Defaults to its original source index. */
  getItemKey?: (item: T, sourceIndex: number) => TItemKey;
  /** Return null/undefined for standalone items that do not belong to a group. */
  getGroupKey?: (item: T, sourceIndex: number) => TGroupKey | null | undefined;
  /** Optional explicit ordering for group keys. Unlisted groups follow first-seen order. */
  groupOrder?: readonly TGroupKey[];
  /** Optional comparator for ordering group keys; overrides groupOrder. */
  compareGroups?: (left: TGroupKey, right: TGroupKey) => number;
}

export interface IndexMappingEntry<T, TItemKey extends IndexMappingKey, TGroupKey extends IndexMappingKey> {
  item: T;
  itemKey: TItemKey;
  sourceIndex: number;
  displayIndex: number;
  groupKey: TGroupKey | null;
  groupIndex: number | null;
  indexWithinGroup: number;
  groupSize: number;
  groupStartIndex: number;
  groupEndIndex: number;
}

export interface IndexMappingGroup<TGroupKey extends IndexMappingKey> {
  key: TGroupKey;
  index: number;
  startIndex: number;
  endIndex: number;
  size: number;
}

export interface IndexMapping<T, TItemKey extends IndexMappingKey, TGroupKey extends IndexMappingKey> {
  entries: IndexMappingEntry<T, TItemKey, TGroupKey>[];
  groups: IndexMappingGroup<TGroupKey>[];
  groupKeyByIndex: TGroupKey[];
  sourceIndexByItemKey: Map<TItemKey, number>;
  displayIndexByItemKey: Map<TItemKey, number>;
  sourceIndexByDisplayIndex: number[];
  displayIndexBySourceIndex: number[];
  groupIndexByKey: Map<TGroupKey, number>;
  groupStartIndexByKey: Map<TGroupKey, number>;
  groupEndIndexByKey: Map<TGroupKey, number>;
  groupSizeByKey: Map<TGroupKey, number>;
}

interface IndexedItem<T, TItemKey extends IndexMappingKey, TGroupKey extends IndexMappingKey> {
  item: T;
  itemKey: TItemKey;
  sourceIndex: number;
  groupKey: TGroupKey | null;
}

/**
 * Creates a stable, bidirectional mapping between source and display indices.
 * Group members are projected contiguously while retaining their source order.
 * Standalone items remain individual units in their original relative order.
 *
 * The returned Maps avoid object-key collisions (including "__proto__") and
 * preserve numeric and string identities as distinct keys.
 */
export function createIndexMapping<
  T,
  TItemKey extends IndexMappingKey = number,
  TGroupKey extends IndexMappingKey = string,
>(
  items: readonly T[],
  options: IndexMappingOptions<T, TItemKey, TGroupKey> = {},
): IndexMapping<T, TItemKey, TGroupKey> {
  type Unit = { groupKey: TGroupKey | null; items: Array<IndexedItem<T, TItemKey, TGroupKey>> };
  const units: Unit[] = [];
  const groupedUnits = new Map<TGroupKey, Unit>();
  const seenItemKeys = new Set<TItemKey>();

  items.forEach((item, sourceIndex) => {
    const itemKey = (options.getItemKey
      ? options.getItemKey(item, sourceIndex)
      : sourceIndex) as TItemKey;
    if (
      (typeof itemKey !== "string" && typeof itemKey !== "number") ||
      (typeof itemKey === "number" && !Number.isFinite(itemKey))
    ) {
      throw new TypeError("Item keys must be finite numbers or strings.");
    }
    if (seenItemKeys.has(itemKey)) {
      throw new Error(`Duplicate item key: ${String(itemKey)}`);
    }
    seenItemKeys.add(itemKey);

    const rawGroupKey = options.getGroupKey?.(item, sourceIndex);
    const groupKey = rawGroupKey == null ? null : rawGroupKey;
    if (
      groupKey !== null &&
      typeof groupKey !== "string" &&
      (typeof groupKey !== "number" || !Number.isFinite(groupKey))
    ) {
      throw new TypeError("Group keys must be finite numbers, strings, null or undefined.");
    }
    const indexed = { item, itemKey, sourceIndex, groupKey };

    if (groupKey === null) {
      units.push({ groupKey: null, items: [indexed] });
      return;
    }

    let unit = groupedUnits.get(groupKey);
    if (!unit) {
      unit = { groupKey, items: [] };
      groupedUnits.set(groupKey, unit);
      units.push(unit);
    }
    unit.items.push(indexed);
  });

  if (options.compareGroups) {
    const firstSeen = new Map<TGroupKey, number>();
    units.forEach((unit, index) => {
      if (unit.groupKey !== null && !firstSeen.has(unit.groupKey)) firstSeen.set(unit.groupKey, index);
    });
    const grouped = units.filter((unit): unit is Unit & { groupKey: TGroupKey } => unit.groupKey !== null);
    grouped.sort((a, b) => {
      const compared = options.compareGroups!(a.groupKey, b.groupKey);
      return compared || firstSeen.get(a.groupKey)! - firstSeen.get(b.groupKey)!;
    });
    // Reorder only group slots. Standalone items keep their exact display slots.
    let groupCursor = 0;
    const reordered = units.map((unit) => unit.groupKey === null ? unit : grouped[groupCursor++]);
    units.splice(0, units.length, ...reordered);
  } else if (options.groupOrder?.length) {
    const order = new Map<TGroupKey, number>();
    options.groupOrder.forEach((key, index) => {
      if (!order.has(key)) order.set(key, index);
    });
    const firstSeen = new Map<TGroupKey, number>();
    units.forEach((unit, index) => {
      if (unit.groupKey !== null && !firstSeen.has(unit.groupKey)) firstSeen.set(unit.groupKey, index);
    });
    const grouped = units.filter((unit): unit is Unit & { groupKey: TGroupKey } => unit.groupKey !== null);
    grouped.sort((a, b) =>
      (order.get(a.groupKey) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(b.groupKey) ?? Number.MAX_SAFE_INTEGER) ||
      firstSeen.get(a.groupKey)! - firstSeen.get(b.groupKey)!,
    );
    // Reorder only group slots. Standalone items keep their exact display slots.
    let groupCursor = 0;
    const reordered = units.map((unit) => unit.groupKey === null ? unit : grouped[groupCursor++]);
    units.splice(0, units.length, ...reordered);
  }

  const entries: IndexMappingEntry<T, TItemKey, TGroupKey>[] = [];
  const sourceIndexByItemKey = new Map<TItemKey, number>();
  const displayIndexByItemKey = new Map<TItemKey, number>();
  const sourceIndexByDisplayIndex: number[] = [];
  const displayIndexBySourceIndex = new Array<number>(items.length);
  const groupIndexByKey = new Map<TGroupKey, number>();
  const groupStartIndexByKey = new Map<TGroupKey, number>();
  const groupEndIndexByKey = new Map<TGroupKey, number>();
  const groupSizeByKey = new Map<TGroupKey, number>();
  const groups: IndexMappingGroup<TGroupKey>[] = [];
  const groupKeyByIndex: TGroupKey[] = [];
  let nextGroupIndex = 0;

  for (const unit of units) {
    const groupStartIndex = entries.length;
    const groupIndex = unit.groupKey === null ? null : nextGroupIndex++;
    if (unit.groupKey !== null) {
      groupIndexByKey.set(unit.groupKey, groupIndex!);
      groupStartIndexByKey.set(unit.groupKey, groupStartIndex);
      groupEndIndexByKey.set(unit.groupKey, groupStartIndex + unit.items.length - 1);
      groupSizeByKey.set(unit.groupKey, unit.items.length);
      groupKeyByIndex.push(unit.groupKey);
      groups.push({
        key: unit.groupKey,
        index: groupIndex!,
        startIndex: groupStartIndex,
        endIndex: groupStartIndex + unit.items.length - 1,
        size: unit.items.length,
      });
    }

    unit.items.forEach(({ item, itemKey, sourceIndex }, indexWithinGroup) => {
      const displayIndex = entries.length;
      entries.push({
        item,
        itemKey,
        sourceIndex,
        displayIndex,
        groupKey: unit.groupKey,
        groupIndex,
        indexWithinGroup,
        groupSize: unit.items.length,
        groupStartIndex,
        groupEndIndex: groupStartIndex + unit.items.length - 1,
      });
      sourceIndexByItemKey.set(itemKey, sourceIndex);
      displayIndexByItemKey.set(itemKey, displayIndex);
      sourceIndexByDisplayIndex.push(sourceIndex);
      displayIndexBySourceIndex[sourceIndex] = displayIndex;
    });
  }

  return {
    entries,
    groups,
    groupKeyByIndex,
    sourceIndexByItemKey,
    displayIndexByItemKey,
    sourceIndexByDisplayIndex,
    displayIndexBySourceIndex,
    groupIndexByKey,
    groupStartIndexByKey,
    groupEndIndexByKey,
    groupSizeByKey,
  };
}

export function resolveDisplayIndex<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  displayIndex: number,
): IndexMappingEntry<T, TItemKey, TGroupKey> | null {
  if (!Number.isInteger(displayIndex) || displayIndex < 0) return null;
  return mapping.entries[displayIndex] ?? null;
}

export function resolveSourceIndex<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  sourceIndex: number,
): IndexMappingEntry<T, TItemKey, TGroupKey> | null {
  if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= mapping.displayIndexBySourceIndex.length) return null;
  const displayIndex = mapping.displayIndexBySourceIndex[sourceIndex];
  return mapping.entries[displayIndex] ?? null;
}

export function resolveItemKey<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  itemKey: TItemKey,
): IndexMappingEntry<T, TItemKey, TGroupKey> | null {
  const displayIndex = mapping.displayIndexByItemKey.get(itemKey);
  return displayIndex === undefined ? null : mapping.entries[displayIndex] ?? null;
}

/** Move a complete group as one unit, preserving the order of its members. */
/**
 * Move a group one position among the other groups.
 *
 * Only the source slots occupied by the moving group and its adjacent group
 * are exchanged. Standalone items and unrelated groups retain their canonical
 * source slots, while the order of members inside both groups is preserved.
 */
export function moveIndexGroup<
  T,
  TGroupKey extends IndexMappingKey,
>(
  items: readonly T[],
  groupKey: TGroupKey,
  direction: "up" | "down",
  getGroupKey: (item: T, sourceIndex: number) => TGroupKey | null | undefined,
  groupOrder?: readonly TGroupKey[],
): T[] | null {
  if (direction !== "up" && direction !== "down") {
    throw new TypeError("Group movement direction must be up or down.");
  }
  if (
    (typeof groupKey !== "string" && typeof groupKey !== "number") ||
    (typeof groupKey === "number" && !Number.isFinite(groupKey))
  ) {
    throw new TypeError("Group keys must be finite numbers or strings.");
  }
  const groupKeys: TGroupKey[] = [];
  const groupItems = new Map<TGroupKey, T[]>();
  for (let sourceIndex = 0; sourceIndex < items.length; sourceIndex += 1) {
    const key = getGroupKey(items[sourceIndex], sourceIndex);
    if (key == null) continue;
    if (
      (typeof key !== "string" && typeof key !== "number") ||
      (typeof key === "number" && !Number.isFinite(key))
    ) {
      throw new TypeError("Group keys must be finite numbers, strings, null or undefined.");
    }
    let members = groupItems.get(key);
    if (!members) {
      members = [];
      groupItems.set(key, members);
      groupKeys.push(key);
    }
    members.push(items[sourceIndex]);
  }

  const orderedGroupKeys = groupOrder?.length
    ? [
        ...groupOrder.filter((key, index) => groupItems.has(key) && groupOrder.indexOf(key) === index),
        ...groupKeys.filter((key) => !groupOrder.includes(key)),
      ]
    : groupKeys;
  const currentPosition = orderedGroupKeys.findIndex((key) => key === groupKey);
  const targetPosition = currentPosition + (direction === "up" ? -1 : 1);
  if (currentPosition < 0 || targetPosition < 0 || targetPosition >= groupKeys.length) return null;

  const nextGroupKeys = [...orderedGroupKeys];
  [nextGroupKeys[currentPosition], nextGroupKeys[targetPosition]] = [
    nextGroupKeys[targetPosition],
    nextGroupKeys[currentPosition],
  ];
  const groupedSlots: number[] = [];
  for (let sourceIndex = 0; sourceIndex < items.length; sourceIndex += 1) {
    if (getGroupKey(items[sourceIndex], sourceIndex) != null) groupedSlots.push(sourceIndex);
  }
  const reorderedMembers = nextGroupKeys.flatMap((key) => groupItems.get(key) ?? []);
  const next = [...items];
  groupedSlots.forEach((sourceIndex, memberIndex) => {
    next[sourceIndex] = reorderedMembers[memberIndex];
  });
  return next;
}

/** Resolve a group by its stable key. */
export function resolveGroupByKey<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  groupKey: TGroupKey,
): IndexMappingGroup<TGroupKey> | null {
  const index = mapping.groupIndexByKey.get(groupKey);
  return index === undefined ? null : mapping.groups[index] ?? null;
}

/** Resolve a group by its current display-order position. */
export function resolveGroupIndex<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  groupIndex: number,
): IndexMappingGroup<TGroupKey> | null {
  if (!Number.isInteger(groupIndex) || groupIndex < 0) return null;
  return mapping.groups[groupIndex] ?? null;
}

/** Resolve which group contains a display position; standalone items return null. */
export function resolveGroupAtDisplayIndex<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  displayIndex: number,
): IndexMappingGroup<TGroupKey> | null {
  const entry = resolveDisplayIndex(mapping, displayIndex);
  return entry?.groupKey == null ? null : resolveGroupByKey(mapping, entry.groupKey);
}

/** Navigate between groups without changing item indices or source data. */
export function resolveAdjacentGroup<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  currentGroupIndex: number,
  direction: "previous" | "next",
): IndexMappingGroup<TGroupKey> | null {
  if (!Number.isInteger(currentGroupIndex) || currentGroupIndex < 0) return null;
  const targetIndex = currentGroupIndex + (direction === "previous" ? -1 : 1);
  return mapping.groups[targetIndex] ?? null;
}

/** Resolve a question/item at a zero-based position within a group. */
export function resolveGroupItem<
  T,
  TItemKey extends IndexMappingKey,
  TGroupKey extends IndexMappingKey,
>(
  mapping: IndexMapping<T, TItemKey, TGroupKey>,
  groupKey: TGroupKey,
  indexWithinGroup: number,
): IndexMappingEntry<T, TItemKey, TGroupKey> | null {
  const group = resolveGroupByKey(mapping, groupKey);
  if (
    !group ||
    !Number.isInteger(indexWithinGroup) ||
    indexWithinGroup < 0 ||
    indexWithinGroup >= group.size
  ) return null;
  return mapping.entries[group.startIndex + indexWithinGroup] ?? null;
}
