const test = require("node:test");
const assert = require("node:assert/strict");

let engine;
test.before(async () => {
  engine = await import("../dist/index.js");
});

test("creates stable bidirectional source/display maps and contiguous groups", () => {
  const items = [
    { id: "a1", group: "A" },
    { id: "loose" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
  ];
  const mapping = engine.createIndexMapping(items, {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });
  assert.deepEqual(mapping.entries.map((entry) => entry.item.id), ["a1", "a2", "loose", "b1"]);
  assert.deepEqual(mapping.sourceIndexByDisplayIndex, [0, 3, 1, 2]);
  assert.deepEqual(mapping.displayIndexBySourceIndex, [0, 2, 3, 1]);
  assert.equal(engine.resolveItemKey(mapping, "a2").displayIndex, 1);
  assert.equal(engine.resolveGroupByKey(mapping, "B").startIndex, 3);
  assert.equal(engine.resolveGroupAtDisplayIndex(mapping, 2), null);
});

test("supports stable group navigation and within-group selection", () => {
  const mapping = engine.createIndexMapping([
    { id: "a1", group: "A" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
  ], {
    getItemKey: (item) => item.id,
    getGroupKey: (item) => item.group,
  });
  assert.equal(engine.resolveAdjacentGroup(mapping, 0, "next").key, "B");
  assert.equal(engine.resolveGroupItem(mapping, "A", 1).itemKey, "a2");
  assert.equal(engine.resolveGroupItem(mapping, "A", 2), null);
});

test("moves a group while retaining source slots for unrelated items", () => {
  const items = [
    { id: "a1", group: "A" },
    { id: "loose" },
    { id: "b1", group: "B" },
    { id: "a2", group: "A" },
    { id: "b2", group: "B" },
  ];
  const moved = engine.moveIndexGroup(items, "B", "up", (item) => item.group);
  assert.deepEqual(moved.map((item) => item.id), ["b1", "loose", "b2", "a1", "a2"]);
  assert.deepEqual(items.map((item) => item.id), ["a1", "loose", "b1", "a2", "b2"]);
});

test("rejects duplicate stable identities", () => {
  assert.throws(
    () => engine.createIndexMapping([{ id: "x" }, { id: "x" }], { getItemKey: (item) => item.id }),
    /duplicate item key/i,
  );
});

test("rejects invalid group movement directions and keys", () => {
  const items = [{ group: "A" }, { group: "B" }];
  assert.throws(
    () => engine.moveIndexGroup(items, "A", "left", (item) => item.group),
    /direction must be up or down/i,
  );
  assert.throws(
    () => engine.moveIndexGroup(items, {}, "up", (item) => item.group),
    /group keys must be finite/i,
  );
});
