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
  }, { origin: "https://example.com" });
  await adapter.navigate("/one", { replace: false, state: { from: "test" } });
  await adapter.navigate("/two", { replace: true });
  assert.equal(adapter.getCurrentUrl(), "/two");
  assert.deepEqual(calls, [
    ["push", "/one", { from: "test" }],
    ["replace", "/two", undefined],
  ]);
});

test("router adapter sends external URLs to hard navigation and never to SPA push", async () => {
  const calls = [];
  const adapter = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: url => calls.push(["push", url]),
    replace: url => calls.push(["replace", url]),
    hardNavigate: (url, options) => calls.push(["hard", url, options.replace]),
  }, { origin: "https://app.example" });

  await assert.rejects(adapter.navigate("https://docs.example/guide", { replace: false }), /external: true/);
  await adapter.navigate("https://docs.example/guide", { replace: false, external: true });
  await adapter.navigate("//cdn.example/assets", { replace: true, external: true });
  await adapter.navigate("/inside", { replace: false });
  assert.deepEqual(calls, [
    ["hard", "https://docs.example/guide", false],
    ["hard", "https://cdn.example/assets", true],
    ["push", "/inside"],
  ]);
});

test("router adapter maps refresh and prefetch without framework imports", async () => {
  const calls = [];
  const adapter = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => {},
    replace: () => {},
    refresh: () => calls.push("refresh"),
    hardRefresh: () => calls.push("hardRefresh"),
    prefetch: url => calls.push(["prefetch", url]),
  }, { origin: "https://app.example" });
  await adapter.refresh();
  await adapter.hardRefresh();
  await adapter.prefetch("/reports");
  assert.deepEqual(calls, ["refresh", "hardRefresh", ["prefetch", "/reports"]]);
});

test("router adapter maps transient state and native history actions", async () => {
  const calls = [];
  const adapter = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => {},
    replace: () => {},
    pushState: (url, state) => calls.push(["pushState", url, state]),
    replaceState: (url, state) => calls.push(["replaceState", url, state]),
    back: () => calls.push(["back"]),
    forward: () => calls.push(["forward"]),
  }, { origin: "https://app.example" });
  await adapter.pushState("/", { dialog: "open" });
  await adapter.replaceState("/", { dialog: "closed" });
  await adapter.back();
  await adapter.forward();
  assert.deepEqual(calls.map(call => call[0]), ["pushState", "replaceState", "back", "forward"]);
});

test("router adapter requires an origin when its current URL is relative", async () => {
  const adapter = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => {},
    replace: () => {},
    hardNavigate: () => {},
  }, { origin: "https://app.example" });
  await assert.doesNotReject(
    adapter.navigate("https://outside.example", { replace: false, external: true }),
  );
  const missingOrigin = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => {},
    replace: () => {},
  });
  await assert.rejects(
    missingOrigin.navigate("/relative", { replace: false }),
    /Pass an absolute HTTP\(S\) origin/i,
  );
});

test("router adapter rejects malformed callback ports and honors pre-aborted signals", async () => {
  assert.throws(() => createRouterAdapter({}), /getCurrentUrl/i);
  const adapter = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => { throw new Error("must not run"); },
    replace: () => { throw new Error("must not run"); },
  }, { origin: "https://example.com" });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    adapter.navigate("/cancel", { replace: false, signal: controller.signal }),
    /aborted/i,
  );
});


test("router adapter uses the explicit hard-navigation callback", async () => {
  const calls = [];
  const adapter = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => { calls.push("push"); },
    replace: () => { calls.push("replace"); },
    hardNavigate: async (url, options) => calls.push(["hard", url, options.replace]),
  }, { origin: "https://example.com" });
  await adapter.navigate("/external-document", { replace: true, hard: true });
  assert.deepEqual(calls, [["hard", "/external-document", true]]);

  const withoutHard = createRouterAdapter({
    getCurrentUrl: () => "/",
    push: () => {},
    replace: () => {},
  }, { origin: "https://example.com" });
  await assert.rejects(
    withoutHard.navigate("/hard", { replace: false, hard: true }),
    /must provide hardNavigate/i,
  );
  await assert.rejects(
    withoutHard.navigate("https://outside.example/", { replace: false, external: true }),
    /must provide hardNavigate/i,
  );
});
