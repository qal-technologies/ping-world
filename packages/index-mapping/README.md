# @ping-world/index-mapping

Framework-independent TypeScript utilities for collections whose canonical source order differs from their grouped, display or navigation order.

The package is prepared for independent npm distribution but has not been published yet.

## Install / import

Until release, monorepo consumers can import it through the @ping-world/index-mapping TypeScript path alias. After publication, install it with:

```bash
npm install @ping-world/index-mapping
```

Then import the public API:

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
- Explicit group ordering reorders group units while standalone units retain their relative positions among those units.
- Moving a group rearranges only source slots occupied by grouped items; standalone source slots remain unchanged.
- Group metadata includes current index, start/end display positions and size.
- Group navigation uses stable group keys and does not mutate the source.
- Duplicate item keys and invalid key types are rejected.
- Maps safely support keys such as `__proto__` and distinguish numeric from string keys.

Rebuild the mapping after insertions, removals, regrouping or reordering. Never persist a display index as an item's identity.

See the [full API guide](https://github.com/qal-technologies/ping-world/blob/platforms-integration/docs/developer/index-mapping-engine.md) for detailed semantics and examples.

- Optional explicit group order preserves a user's logical group sequence even when membership changes; group movement can receive that order as its fifth argument.

## Distribution notes

- The package build emits ESM JavaScript and TypeScript declarations under dist/.
- The npm package file allowlist includes dist/, src/ (for source-map and declaration-map navigation), and this README; tests and monorepo internals are excluded.
- Before the first release, choose and add an explicit license, confirm ownership/access to the @ping-world npm scope, and test the packed tarball in a separate consumer project.
