# Shared ranking library

Ping World's ranking engine is a framework-agnostic TypeScript utility in
packages/core/src/ranking.ts. It is intended for scoreboards, tournaments,
class rankings, competition tables, product rankings and analytics—not only
Quiz.

## Basic use

```ts
import { rankItems } from "@ping-world/core/ranking";

const ranked = rankItems(players, {
  criteria: [
    { id: "points", select: (player) => player.points, direction: "desc" },
  ],
  stableKey: (player) => player.id,
});

// Each result contains item, rank, position, tiePosition, tieCount,
// groupIndex and groupKey.
```

Dense ranking is the default: 1, 1, 2. Stable keys order tied rows for
consistent presentation but do not change their displayed rank.

## Tie policies

- dense: 1, 1, 2 (default; next rank does not skip)
- competition: 1, 1, 3
- ordinal: 1, 2, 3 (every row receives a unique rank)

## Multiple criteria

Criteria are evaluated in order. A later criterion breaks a tie only when
earlier criteria are equal. Directions can be mixed.

```ts
const ranked = rankItems(players, {
  criteria: [
    { id: "points", select: (player) => player.points, direction: "desc" },
    { id: "completion", select: (player) => player.completionPercent, direction: "desc" },
    { id: "duration", select: (player) => player.durationMs, direction: "asc", nulls: "last" },
  ],
  tieMode: "dense",
});
```

A criterion is part of rank equality. If two rows match every criterion, they
share a rank. Use a stableKey only to choose their display order.

## Grouped rankings and pagination

groupBy partitions the input and restarts ranks inside each group. offset and
limit provide bounded pages. includeTiesAtLimit extends a page to include the
full tie group crossing its boundary.

```ts
const regional = rankItems(players, {
  criteria: [{ id: "points", select: (player) => player.points, direction: "desc" }],
  groupBy: (player) => player.region,
  limit: 50,
  includeTiesAtLimit: true,
});
```

Ranks are calculated over the full supplied input before pagination. For very
large datasets, aggregate or rank at the database layer and pass a bounded
window to this in-memory helper; do not load an unbounded leaderboard into a
browser.

## Missing and approximate values

- null and undefined values are placed first or last with the criterion's
  nulls setting (last by default). Null placement is independent of sort
  direction.
- Numeric tolerance groups values into deterministic buckets. It is useful
  for floating-point metrics; it is not a substitute for domain-specific
  rounding rules.
- Dates, strings, booleans and finite numbers are supported.
- Mixed value types within one criterion are rejected.
- Custom comparators must be deterministic and transitive.

## Resource limits and validation

The default maximum input is 10,000 items (configurable up to 100,000).
Returned pages are limited to 5,000 rows. The engine validates criteria,
duplicate criterion IDs, selector values, group keys, stable keys, pagination
and numeric bounds before returning results.

The Quiz-specific buildLiveQuizLeaderboard wrapper adds score/progress
validation, display-name sanitization and a privacy-safe output shape. It uses
dense ranking by default and only uses answer duration when the room explicitly
enables the speed tie-break and every participant in the tied score group has
a valid duration.

## Server-side requirements

The engine is pure computation, not an authorization boundary. Before
displaying rankings, the server must enforce room visibility settings and
project only fields the viewer may see. Never pass raw answers, emails,
authentication identifiers or hidden assessment data into a public leaderboard.
