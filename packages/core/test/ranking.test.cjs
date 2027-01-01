const test = require("node:test");
const assert = require("node:assert/strict");
const { rankItems } = require("../../../.pw-core-tests/core/src/ranking.js");

const people = [
  { id: "c", score: 8, time: 12 },
  { id: "b", score: 10, time: 15 },
  { id: "a", score: 10, time: 15 },
  { id: "d", score: 5, time: 9 },
];

test("defaults to dense ranks: 1, 1, 2", () => {
  const result = rankItems(people, {
    criteria: [{ id: "score", select: (person) => person.score, direction: "desc" }],
    stableKey: (person) => person.id,
  });
  assert.deepEqual(result.map(({ item, rank }) => [item.id, rank]), [
    ["a", 1], ["b", 1], ["c", 2], ["d", 3],
  ]);
  assert.equal(result[0].tieCount, 2);
  assert.equal(result[1].tiePosition, 2);
});

test("supports competition and ordinal ranking as optional policies", () => {
  const criteria = [{ id: "score", select: (person) => person.score, direction: "desc" }];
  assert.deepEqual(rankItems(people, { criteria, tieMode: "competition" }).map((row) => row.rank), [1, 1, 3, 4]);
  assert.deepEqual(rankItems(people, { criteria, tieMode: "ordinal" }).map((row) => row.rank), [1, 2, 3, 4]);
});

test("supports multiple criteria and explicit tie-breaks", () => {
  const result = rankItems(people, {
    criteria: [
      { id: "score", select: (person) => person.score, direction: "desc" },
      { id: "time", select: (person) => person.time, direction: "asc" },
    ],
    stableKey: (person) => person.id,
  });
  assert.deepEqual(result.map(({ item, rank }) => [item.id, rank]), [
    ["a", 1], ["b", 1], ["c", 2], ["d", 3],
  ]);
  const inputStable = rankItems(people, {
    criteria: [{ id: "score", select: (person) => person.score, direction: "desc" }],
  });
  assert.deepEqual(inputStable.slice(0, 2).map((row) => row.item.id), ["b", "a"]);
});

test("supports null placement and numeric tolerance", () => {
  const values = [{ value: 1 }, { value: null }, { value: 1.00001 }];
  const result = rankItems(values, {
    criteria: [{ id: "value", select: (item) => item.value, direction: "asc", nulls: "last", tolerance: 0.001 }],
  });
  assert.deepEqual(result.map((row) => row.rank), [1, 1, 2]);
  assert.equal(result[2].item.value, null);
});

test("calculates rank before pagination and supports empty input", () => {
  const criteria = [{ id: "score", select: (person) => person.score, direction: "desc" }];
  assert.equal(rankItems([], { criteria }).length, 0);
  const page = rankItems(people, { criteria, offset: 2, limit: 2 });
  assert.deepEqual(page.map((row) => [row.item.id, row.rank, row.position]), [
    ["c", 2, 3], ["d", 3, 4],
  ]);
});

test("validates criteria, selectors, values and bounds", () => {
  assert.throws(() => rankItems(people, { criteria: [] }), /at least one/i);
  assert.throws(() => rankItems(people, { criteria: [{ id: "bad", select: () => Number.NaN }] }), /unsupported value/i);
  assert.throws(() => rankItems(people, { criteria: [{ id: "score", select: (p) => p.score }], limit: 6000 }), /limit/i);
  assert.throws(() => rankItems(people, { criteria: [{ id: "score", select: (p) => p.score }, { id: "score", select: (p) => p.time }] }), /unique/i);
});

test("supports independent group rankings and tie-preserving page limits", () => {
  const grouped = rankItems(people, {
    criteria: [{ id: "score", select: (person) => person.score, direction: "desc" }],
    stableKey: (person) => person.id,
    groupBy: (person) => person.id === "d" ? "B" : "A",
  });
  assert.deepEqual(grouped.map((row) => [row.groupKey, row.rank]), [
    ["A", 1], ["A", 1], ["A", 2], ["B", 1],
  ]);

  const page = rankItems(people, {
    criteria: [{ id: "score", select: (person) => person.score, direction: "desc" }],
    stableKey: (person) => person.id,
    limit: 1,
    includeTiesAtLimit: true,
  });
  assert.equal(page.length, 2);
  assert.deepEqual(page.map((row) => row.rank), [1, 1]);
});

test("bounds input size before sorting", () => {
  assert.throws(
    () => rankItems(people, {
      criteria: [{ id: "score", select: (person) => person.score }],
      maxItems: 2,
    }),
    /cannot exceed 2/i,
  );
});

test("supports date criteria and rejects mixed value types", () => {
  const items = [
    { id: "later", at: new Date("2026-12-26T12:00:00.000Z") },
    { id: "earlier", at: new Date("2026-12-25T12:00:00.000Z") },
  ];
  assert.deepEqual(rankItems(items, {
    criteria: [{ id: "date", select: (item) => item.at, direction: "asc" }],
  }).map((row) => row.item.id), ["earlier", "later"]);
  assert.throws(() => rankItems([{ value: "one" }, { value: 2 }], {
    criteria: [{ id: "mixed", select: (item) => item.value }],
  }), /mixed value types/i);
});

test("keeps null placement independent of sort direction", () => {
  const values = [{ score: 1 }, { score: null }, { score: 2 }];
  const result = rankItems(values, {
    criteria: [{ id: "score", select: (item) => item.score, direction: "desc", nulls: "last" }],
  });
  assert.deepEqual(result.map((row) => row.item.score), [2, 1, null]);
});

test("validates stable key types even for one-row inputs", () => {
  assert.throws(() => rankItems([{ id: "x" }], {
    criteria: [{ id: "id", select: (item) => item.id }],
    stableKey: () => Number.NaN,
  }), /stable keys/i);
});
