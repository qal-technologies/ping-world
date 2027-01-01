# Generic Index Mapping Engine

The Ping World core index-mapping engine is a framework-independent utility for collections whose canonical storage order differs from their display, navigation or grouped order.

Engine source: `packages/index-mapping/src/index.ts`  
Core compatibility facade: `packages/core/src/indexMapping.ts`

Import from the core package:

```ts
import {
  createIndexMapping,
  resolveDisplayIndex,
  resolveSourceIndex,
  resolveItemKey,
  moveIndexGroup,
  resolveGroupByKey,
  resolveGroupIndex,
  resolveGroupAtDisplayIndex,
  resolveAdjacentGroup,
} from "@ping-world/core/index-mapping";
```

## Why it exists

Applications often persist records in one order but display them grouped, filtered or sorted in another. Using a display position to update a source array can modify the wrong record when groups are interleaved or change size.

The engine creates an explicit mapping between:

- **Source index:** the canonical position in the original array.
- **Display index:** the contiguous position in the projected view.
- **Stable item key:** the item's durable identity, independent of either index.
- **Group key:** the identity of a logical category/group, if any.

Never persist a display index as an item's identity. Resolve it to a stable key or source index first.

## Basic usage

```ts
const mapping = createIndexMapping(records, {
  getItemKey: (record) => record.id,
  getGroupKey: (record) => record.sectionId ?? null,
});

// Render in logical display order.
const visibleRecords = mapping.entries.map((entry) => entry.item);

// Convert a display position back to its canonical source position.
const sourceIndex = mapping.sourceIndexByDisplayIndex[displayIndex];

// Or resolve safely:
const entry = resolveDisplayIndex(mapping, displayIndex);
const sourceEntry = resolveSourceIndex(mapping, sourceIndex);
const stableEntry = resolveItemKey(mapping, recordId);
```

## Ordering rules

1. The first occurrence of a group establishes that group's default position.
2. All members of a group are projected contiguously.
3. Members retain their original source order.
4. Items without a group key remain standalone units and retain their relative order.
5. A group can move one position among groups with `moveIndexGroup`; grouped members are reassigned across the existing grouped source slots in the new order, preserving each group's member order and leaving standalone source slots unchanged.
6. Every time the source collection changes (insert, delete, regroup or reorder), rebuild the mapping. The engine is immutable and does not retain stale state.

Optional `groupOrder` places listed groups in the requested order, followed by unlisted groups in first-seen order. `compareGroups` provides custom group ordering and takes precedence over `groupOrder`. Explicit group ordering reorders group units among group-unit positions. Standalone units retain their relative positions in that unit sequence. Because groups can contain different numbers of items, standalone numeric display indices may shift when a group moves or changes size.

## Returned mapping

- `entries`: items in display order, with source/display indices and group boundaries.
- `groups` / `groupKeyByIndex`: groups in current display order with stable keys, positions, start/end indices and sizes.
- `sourceIndexByItemKey` / `displayIndexByItemKey`: stable-key lookup Maps.
- `sourceIndexByDisplayIndex` / `displayIndexBySourceIndex`: bidirectional numeric maps.
- `groupIndexByKey`, `groupStartIndexByKey`, `groupEndIndexByKey`, `groupSizeByKey`: group metadata Maps.

Maps are used instead of plain objects to safely support arbitrary string keys such as `__proto__`, and to keep numeric and string keys distinct. Duplicate item keys and invalid key types are rejected.

## Group navigation and edits

Use stable group keys to navigate between groups. `resolveGroupByKey` finds a group by identity, `resolveGroupIndex` resolves a current group position, `resolveGroupAtDisplayIndex` identifies the group under a displayed item, and `resolveAdjacentGroup` supports previous/next group navigation. Use the group's start/end display positions to render boundaries, but resolve each displayed item through its entry before reading or mutating canonical data. Moving a group changes which grouped item occupies each grouped source slot; standalone source slots are not rewritten.

After adding/removing a member, regrouping or moving a group, rebuild the mapping from the updated canonical array. This automatically recalculates group sizes and all subsequent display indices. Existing item identity and item-specific state should be keyed by stable item key, not by index.

## Scope and limitations

This is an in-memory, synchronous mapping engine. It does not mutate input arrays, persist data, define database ordering, or manage concurrent updates. It does not decide application-specific rules such as whether a group may be empty or whether standalone items may move across group boundaries. Those policies belong to the consuming application.

The engine is suitable for quiz/question banks, document sections, media playlists, task boards, categorized catalogues, form sections and other index-based interfaces. It has no React, Next.js, browser, Node-only or Supabase dependency.


## Standalone package

The engine source now lives in `packages/index-mapping`, with independent package metadata, TypeScript declarations configuration, build/test scripts and a package README. Its intended public import is `@ping-world/index-mapping`. The package is prepared for independent npm distribution with ESM output, TypeScript declarations, an allowlisted tarball and a package-scoped dry-run check. It is not published yet. Before the first release, choose and add an explicit license, confirm access to the @ping-world npm scope, and test the packed tarball from a separate consumer project. `@ping-world/core/index-mapping` remains as a backwards-compatible facade for Ping World consumers.


When the group order is persisted by a consuming application, pass it as `groupOrder` to `createIndexMapping` and as the optional fifth argument to `moveIndexGroup`. This keeps logical group order stable when the first item in a group is removed or when the source array's first-seen group order no longer matches the user's chosen order. `moveIndexGroup` then rearranges only grouped source slots; standalone items remain in their original slots.
