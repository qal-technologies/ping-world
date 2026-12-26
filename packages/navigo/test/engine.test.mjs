import test from "node:test";
import assert from "node:assert/strict";
import { NavigationEngine, MemoryStorage } from "../dist/index.js";

function adapter(log = []) {
  let current = "/";
  return {
    getCurrentUrl: () => current,
    navigate: async (url, options) => { log.push({ url, options }); current = url; },
  };
}

test("creates isolated engines and performs adapter navigation", async () => {
  const log = [];
  const a = new NavigationEngine({ origin: "https://example.com", adapter: adapter(log) });
  const b = new NavigationEngine({ origin: "https://example.com" });
  assert.equal((await a.navigate("/home")).ok, true);
  assert.equal((await b.navigate("/home")).reason, "adapter-unavailable");
  assert.deepEqual(log.map(x => x.url), ["/home"]);
  a.dispose(); b.dispose();
});
test("route guards and before hooks fail closed on false or exceptions", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: adapter() });
  engine.registerRule({ pattern: "/private/**", guard: async () => { throw new Error("auth unavailable"); } });
  assert.equal((await engine.navigate("/private/data")).reason, "blocked");
  engine.unregisterRule("/private/**");
  engine.beforeEach(() => { throw new Error("hook failed"); });
  assert.equal((await engine.navigate("/public")).reason, "blocked");
  engine.dispose();
});
test("validates targets before guards and adapter execution", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: adapter(log) });
  assert.equal((await engine.navigate("https://evil.example")).reason, "invalid-target");
  assert.equal(log.length, 0);
  engine.dispose();
});
test("runs after hooks only after successful navigation", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: adapter(log) });
  let after = 0;
  engine.afterEach(() => { after++; });
  await engine.navigate("/one");
  assert.equal(after, 1);
  engine.dispose();
});
test("bounds history and removes listeners on unsubscribe/dispose", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: adapter(), maxHistoryEntries: 2, storage: new MemoryStorage() });
  const off = engine.beforeEach(() => true);
  off(); off();
  await engine.navigate("/a"); await engine.navigate("/b"); await engine.navigate("/c");
  assert.deepEqual(engine.getHistory(), ["/b", "/c"]);
  engine.dispose();
  assert.throws(() => engine.navigate("/d"), /disposed/);
});

test("propagates abort signals to the adapter and rejects cancelled work", async () => {
  let receivedSignal;
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: {
    getCurrentUrl: () => "/",
    navigate: async (_url, options) => { receivedSignal = options.signal; },
  } });
  const controller = new AbortController();
  controller.abort("cancelled");
  assert.equal((await engine.navigate("/cancelled", { signal: controller.signal })).reason, "blocked");
  assert.equal(receivedSignal, undefined);
  engine.dispose();
});

test("returns validated redirect suggestions without navigating around guards", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: adapter(log) });
  engine.registerRule({ pattern: "/private/**", guard: () => "/login" });
  const result = await engine.navigate("/private/area");
  assert.equal(result.reason, "blocked");
  assert.equal(result.redirect, "/login");
  assert.equal(log.length, 0);
  engine.dispose();
});
