const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createIndexMapping,
  resolveDisplayIndex,
  resolveSourceIndex,
  resolveItemKey,
  moveIndexGroup,
  resolveGroupByKey,
  resolveGroupIndex,
  resolveGroupAtDisplayIndex,
  resolveAdjacentGroup,
  resolveGroupItem,
} = require("../../../.pw-core-tests/core/src/indexMapping.js");

test("maps grouped items contiguously and keeps source/display indices bidirectional", () => {
  const items = [
    { id: "a1", group: "A" },
    { id: "loose" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
    { id: "b2", group: "B" },
  ];
  const mapping = createIndexMapping(items, {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });

  assert.deepEqual(mapping.entries.map((entry) => entry.item.id), [
    "a1", "a2", "loose", "b1", "b2",
  ]);
  assert.deepEqual(mapping.sourceIndexByDisplayIndex, [0, 3, 1, 2, 4]);
  assert.deepEqual(mapping.displayIndexBySourceIndex, [0, 2, 3, 1, 4]);
  assert.equal(mapping.displayIndexByItemKey.get("a2"), 1);
  assert.equal(mapping.sourceIndexByItemKey.get("a2"), 3);
  assert.equal(mapping.groupIndexByKey.get("B"), 1);
  assert.equal(mapping.groupStartIndexByKey.get("A"), 0);
  assert.equal(mapping.groupEndIndexByKey.get("A"), 1);
  assert.equal(mapping.groupSizeByKey.get("A"), 2);
});

test("resolves display positions, source positions and stable keys safely", () => {
  const mapping = createIndexMapping([{ id: "one" }, { id: "two" }], {
    getItemKey: (item) => item.id,
  });
  assert.equal(resolveDisplayIndex(mapping, 1).itemKey, "two");
  assert.equal(resolveSourceIndex(mapping, 0).itemKey, "one");
  assert.equal(resolveItemKey(mapping, "two").sourceIndex, 1);
  assert.equal(resolveDisplayIndex(mapping, -1), null);
  assert.equal(resolveDisplayIndex(mapping, 1.25), null);
  assert.equal(resolveSourceIndex(mapping, 8), null);
  assert.equal(resolveItemKey(mapping, "missing"), null);
});

test("uses safe Map keys and rejects duplicate stable item identities", () => {
  const mapping = createIndexMapping([{ id: "__proto__" }, { id: "constructor" }], {
    getItemKey: (item) => item.id,
  });
  assert.equal(mapping.sourceIndexByItemKey.get("__proto__"), 0);
  assert.throws(() => createIndexMapping([{ id: "same" }, { id: "same" }], {
    getItemKey: (item) => item.id,
  }), /duplicate item key/i);
});

test("supports explicit group ordering without changing order within groups", () => {
  const items = [
    { id: "b1", group: "B" },
    { id: "a1", group: "A" },
    { id: "b2", group: "B" },
    { id: "c1", group: "C" },
  ];
  const mapping = createIndexMapping(items, {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
    groupOrder: ["C", "B"],
  });
  assert.deepEqual(mapping.entries.map((entry) => entry.item.id), ["c1", "b1", "b2", "a1"]);
});

test("supports custom group comparison", () => {
  const mapping = createIndexMapping([{ group: 10 }, { group: 2 }, { group: 1 }], {
    getGroupKey: (item) => item.group,
    compareGroups: (a, b) => a - b,
  });
  assert.deepEqual(mapping.entries.map((entry) => entry.groupKey), [1, 2, 10]);
});

test("moves a complete group as one unit and retains member order", () => {
  const items = [
    { id: "a1", group: "A" },
    { id: "standalone" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
    { id: "b2", group: "B" },
  ];
  const moved = moveIndexGroup(items, "B", "up", (item) => item.group);
  assert.deepEqual(moved.map((item) => item.id), [
    "b1", "standalone", "b2", "a1", "a2",
  ]);
  assert.equal(moveIndexGroup(items, "A", "up", (item) => item.group), null);
  assert.equal(moveIndexGroup(items, "missing", "up", (item) => item.group), null);
});


test("resolves group navigation and boundaries without changing item mappings", () => {
  const mapping = createIndexMapping([
    { id: "a1", group: "A" },
    { id: "standalone" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
  ], {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });

  assert.deepEqual(mapping.groups, [
    { key: "A", index: 0, startIndex: 0, endIndex: 1, size: 2 },
    { key: "B", index: 1, startIndex: 3, endIndex: 3, size: 1 },
  ]);
  assert.equal(resolveGroupByKey(mapping, "B").startIndex, 3);
  assert.equal(resolveGroupIndex(mapping, 0).key, "A");
  assert.equal(resolveGroupAtDisplayIndex(mapping, 1).key, "A");
  assert.equal(resolveGroupAtDisplayIndex(mapping, 2), null);
  assert.equal(resolveAdjacentGroup(mapping, 0, "next").key, "B");
  assert.equal(resolveAdjacentGroup(mapping, 0, "previous"), null);
  assert.equal(resolveAdjacentGroup(mapping, 1, "next"), null);
  assert.deepEqual(mapping.sourceIndexByDisplayIndex, [0, 3, 1, 2]);
});

test("rebuilding after insertions and removals recalculates all affected group indices", () => {
  const before = [
    { id: "a1", group: "A" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
  ];
  const first = createIndexMapping(before, {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });
  assert.deepEqual(first.sourceIndexByDisplayIndex, [0, 2, 1]);

  const after = [
    ...before,
    { id: "a3", group: "A" },
    { id: "loose" },
  ];
  const expanded = createIndexMapping(after, {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });
  assert.deepEqual(expanded.entries.map((entry) => entry.item.id), [
    "a1", "a2", "a3", "b1", "loose",
  ]);
  assert.equal(expanded.groupSizeByKey.get("A"), 3);
  assert.equal(expanded.groupStartIndexByKey.get("B"), 3);

  const reduced = createIndexMapping(after.filter((item) => item.id !== "a2"), {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });
  assert.deepEqual(reduced.entries.map((entry) => entry.item.id), [
    "a1", "a3", "b1", "loose",
  ]);
  assert.equal(reduced.groupSizeByKey.get("A"), 2);
  assert.equal(reduced.groupStartIndexByKey.get("B"), 2);
});

test("resolves positions within a group independently from source indices", () => {
  const mapping = createIndexMapping([
    { id: "a1", group: "A" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
  ], {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });
  assert.equal(resolveGroupItem(mapping, "A", 0).itemKey, "a1");
  assert.equal(resolveGroupItem(mapping, "A", 1).itemKey, "a2");
  assert.equal(resolveGroupItem(mapping, "A", 2), null);
  assert.equal(resolveGroupItem(mapping, "missing", 0), null);
});

test("explicit group order reorders only group slots and keeps standalone positions", () => {
  const items = [
    { id: "a1", group: "A" },
    { id: "standalone" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
    { id: "b2", group: "B" },
  ];
  const mapping = createIndexMapping(items, {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
    groupOrder: ["B", "A"],
  });
  assert.deepEqual(mapping.entries.map((entry) => entry.item.id), [
    "b1", "b2", "standalone", "a1", "a2",
  ]);
  assert.equal(mapping.groupStartIndexByKey.get("B"), 0);
  assert.equal(mapping.groupStartIndexByKey.get("A"), 3);
  assert.deepEqual(mapping.sourceIndexByDisplayIndex, [2, 4, 1, 0, 3]);
});

test("group movement honors persisted group order even when source first-seen order differs", () => {
  const items = [
    { id: "a1", group: "A" },
    { id: "standalone" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
    { id: "b2", group: "B" },
  ];
  const moved = moveIndexGroup(items, "A", "up", (item) => item.group, ["B", "A"]);
  assert.deepEqual(moved.map((item) => item.id), [
    "a1", "standalone", "a2", "b1", "b2",
  ]);
  const mapping = createIndexMapping(moved, {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
    groupOrder: ["A", "B"],
  });
  assert.deepEqual(mapping.entries.map((entry) => entry.item.id), [
    "a1", "a2", "standalone", "b1", "b2",
  ]);
});
