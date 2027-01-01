const test = require("node:test");
const assert = require("node:assert/strict");
const { createSerializedWriteQueue } = require("../../../.pw-core-tests/core/src/serializedWriteQueue.js");

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test("serialized write queue coalesces stale queued writes", async () => {
  const queue = createSerializedWriteQueue();
  const firstGate = deferred();
  const calls = [];

  const first = queue.enqueue(async () => {
    calls.push("first:start");
    await firstGate.promise;
    calls.push("first:end");
  });
  const stale = queue.enqueue(() => { calls.push("stale"); });
  const latest = queue.enqueue(() => { calls.push("latest"); });

  firstGate.resolve();
  assert.equal(await first, true);
  assert.equal(await stale, false);
  assert.equal(await latest, true);
  assert.deepEqual(calls, ["first:start", "first:end", "latest"]);
});

test("invalidating a queue prevents pending writes from running", async () => {
  const queue = createSerializedWriteQueue();
  const gate = deferred();
  const calls = [];

  const active = queue.enqueue(async () => {
    calls.push("active");
    await gate.promise;
  });
  const pending = queue.enqueue(() => { calls.push("pending"); });
  queue.invalidate();
  gate.resolve();

  assert.equal(await active, true);
  assert.equal(await pending, false);
  assert.deepEqual(calls, ["active"]);
});

test("a failed write does not poison subsequent queued writes", async () => {
  const queue = createSerializedWriteQueue();
  const calls = [];
  const failed = queue.enqueue(() => { throw new Error("storage unavailable"); });
  const next = queue.enqueue(() => { calls.push("recovered"); });

  await assert.rejects(failed, /storage unavailable/);
  assert.equal(await next, true);
  assert.deepEqual(calls, ["recovered"]);
});
