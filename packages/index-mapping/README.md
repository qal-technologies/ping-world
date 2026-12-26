# @ping-world/index-mapping

Framework-independent TypeScript utilities for collections whose canonical source order differs from their grouped, display or navigation order.

> This package is currently maintained inside the Ping World monorepo and is not published to npm yet.

## Install / import

When published, the intended package entry point will be:

```ts
import {
  createIndexMapping,
  resolveDisplayIndex,
  resolveSourceIndex,
  resolveItemKey,
  resolveGroupByKey,
  resolveGroupIndex,
  resolveGroupAtDisplayIndex,
  resolveAdjacentGroup,
  resolveGroupItem,
  moveIndexGroup,
} from "@ping-world/index-mapping";
```

## Example

```ts
const mapping = createIndexMapping(questions, {
  getItemKey: (question) => question.id,
  getGroupKey: (question) => question.sectionId ?? null,
});

// Display in grouped order without rewriting the canonical array.
const displayItems = mapping.entries.map((entry) => entry.item);

// Translate a visible position to the original array position.
const sourceIndex = mapping.sourceIndexByDisplayIndex[displayIndex];

// Jump directly to a group or to a position inside it.
const group = resolveGroupByKey(mapping, "section-b");
const secondQuestion = resolveGroupItem(mapping, "section-b", 1);

// Move a complete group up/down while retaining member order.
const reorderedSource = moveIndexGroup(
  questions,
  "section-b",
  "up",
  (question) => question.sectionId,
);
```

## Guarantees

- Stable item keys are independent of source and display indices.
- Source/display mappings are bidirectional.
- Group members are displayed contiguously and retain their relative order.
- Standalone items retain their exact source/display slots when groups are explicitly reordered.
- Group metadata includes current index, start/end display positions and size.
- Group navigation uses stable group keys and does not mutate the source.
- Duplicate item keys and invalid key types are rejected.
- Maps safely support keys such as `__proto__` and distinguish numeric from string keys.

Rebuild the mapping after insertions, removals, regrouping or reordering. Never persist a display index as an item's identity.

See `docs/developer/index-mapping-engine.md` in the monorepo for the full API guide and semantics.

- Optional explicit group order preserves a user's logical group sequence even when membership changes; group movement can receive that order as its fifth argument.
