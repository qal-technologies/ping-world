import test from "node:test";
import assert from "node:assert/strict";
import { createRouterAdapter } from "../dist/adapters.js";

test("router adapter dispatches push and replace through explicit callbacks", async () => {
  let current = "/";
  const calls = [];
  const adapter = createRouterAdapter({
    getCurrentUrl: () => current,
    push: async (url, options) => { calls.push(["push", url, options.state]); current = url; },
    replace: async (url, options) => { calls.push(["replace", url, options.state]); current = url; },
  });
  await adapter.navigate("/one", { replace: false, state: { from: "test" } });
  await adapter.navigate("/two", { replace: true });
  assert.equal(adapter.getCurrentUrl(), "/two");
  assert.deepEqual(calls, [
    ["push", "/one", { from: "test" }],
    ["replace", "/two", undefined],
  ]);
});

test("router adapter rejects malformed callback ports and honors pre-aborted signals", async () => {
  assert.throws(() => createRouterAdapter({}), /getCurrentUrl/i);
  const adapter = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => { throw new Error("must not run"); },
    replace: () => { throw new Error("must not run"); },
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    adapter.navigate("/cancel", { replace: false, signal: controller.signal }),
    /aborted/i,
  );
});
