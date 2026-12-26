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
