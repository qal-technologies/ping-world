import test from "node:test";
import assert from "node:assert/strict";
import { NavigationEngine, MemoryStorage } from "../dist/index.js";

function makeAdapter(log = [], initial = "/") {
  let current = initial;
  const listeners = new Set();
  return {
    getCurrentUrl: () => current,
    navigate: async (url, options) => {
      if (options.signal?.aborted) throw new Error("aborted");
      log.push({ url, options });
      current = url;
      for (const listener of listeners) listener(url);
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    external(url) { current = url; for (const listener of listeners) listener(url); },
    listenerCount: () => listeners.size,
  };
}

test("creates isolated engines and performs adapter navigation", async () => {
  const log = [];
  const a = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  const b = new NavigationEngine({ origin: "https://example.com" });
  assert.equal((await a.navigate("/home")).ok, true);
  assert.equal((await b.navigate("/home")).reason, "adapter-unavailable");
  assert.deepEqual(log.map(x => x.url), ["/home"]);
  a.dispose(); b.dispose();
});

test("route guards receive decoded params and fail closed on false or exceptions", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  let observed = "";
  engine.registerRule({ pattern: "/users/:userId", guard: ({ params }) => { observed = params?.userId ?? ""; return true; } });
  assert.equal((await engine.navigate("/users/alex%20ng")).ok, true);
  assert.equal(observed, "alex ng");
  engine.clearRules();
  engine.registerRule({ pattern: "/private/**", guard: async () => { throw new Error("auth unavailable"); } });
  assert.equal((await engine.navigate("/private/data")).reason, "blocked");
  engine.dispose();
});

test("before hooks fail closed and after hooks run only after successful navigation", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  let after = 0;
  engine.afterEach(() => { after++; });
  engine.beforeEach(() => { throw new Error("hook failed"); });
  assert.equal((await engine.navigate("/blocked")).reason, "blocked");
  assert.equal(after, 0);
  engine.dispose();

  const allowed = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  allowed.afterEach(() => { after++; });
  assert.equal((await allowed.navigate("/ok")).ok, true);
  assert.equal(after, 1);
  allowed.dispose();
});

test("validates targets before guards and adapter execution", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  assert.equal((await engine.navigate("https://evil.example/path")).reason, "invalid-target");
  assert.equal((await engine.navigate("/safe", { params: { q: "x".repeat(9000) } })).reason, "invalid-target");
  assert.equal(log.length, 0);
  engine.dispose();
});

test("follows same-origin redirects and reports the redirect chain", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  engine.registerRule({ pattern: "/old", guard: () => "/new" });
  const result = await engine.navigate("/old");
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.redirectedFrom, ["/old"]);
  assert.deepEqual(log.map(item => item.url), ["/new"]);
  engine.dispose();
});

test("rejects redirect loops and external redirect targets", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  engine.registerRule({ pattern: "/a", guard: () => "/b" });
  engine.registerRule({ pattern: "/b", guard: () => "/a" });
  assert.equal((await engine.navigate("/a")).reason, "redirect-loop");
  engine.clearRules();
  engine.registerRule({ pattern: "/private", guard: () => "https://evil.example" });
  assert.equal((await engine.navigate("/private")).reason, "invalid-target");
  engine.dispose();
});

test("guard timeouts and caller cancellation settle without navigation", async () => {
  const engine = new NavigationEngine({
    origin: "https://example.com", adapter: makeAdapter(), guardTimeoutMs: 10,
  });
  engine.registerRule({ pattern: "/slow", guard: () => new Promise(() => {}) });
  assert.equal((await engine.navigate("/slow")).reason, "timeout");
  engine.clearRules();

  const controller = new AbortController();
  engine.registerRule({ pattern: "/cancel", guard: ({ signal }) => new Promise(resolve => {
    signal.addEventListener("abort", () => resolve(false), { once: true });
  }) });
  const pending = engine.navigate("/cancel", { signal: controller.signal });
  controller.abort();
  assert.equal((await pending).reason, "cancelled");
  engine.dispose();
});

test("a newer navigation cancels pending guard work from an older navigation", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  engine.registerRule({ pattern: "/first", guard: ({ signal }) => new Promise(resolve => {
    signal.addEventListener("abort", () => resolve(false), { once: true });
  }) });
  const first = engine.navigate("/first");
  const second = engine.navigate("/second");
  assert.equal((await first).reason, "cancelled");
  assert.equal((await second).ok, true);
  assert.deepEqual(log.map(item => item.url), ["/second"]);
  engine.dispose();
});

test("base paths are applied once and route rules match paths relative to the mount", async () => {
  const log = [];
  const engine = new NavigationEngine({
    origin: "https://example.com", basePath: "/console/", adapter: makeAdapter(log),
  });
  let checked = false;
  engine.registerRule({ pattern: "/reports/:id", guard: ({ params }) => {
    checked = params?.id === "42"; return true;
  } });
  assert.equal(engine.resolve("/reports/42"), "/console/reports/42");
  assert.equal(engine.resolve("/console/reports/42"), "/console/reports/42");
  assert.equal((await engine.navigate("/reports/42")).ok, true);
  assert.equal(checked, true);
  assert.equal(log[0].url, "/console/reports/42");
  engine.dispose();
});

test("back navigation replaces the current internal entry without duplicating history", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  await engine.navigate("/one");
  await engine.navigate("/two");
  assert.deepEqual(engine.getHistory(), ["/", "/one", "/two"]);
  assert.equal((await engine.back()).ok, true);
  assert.equal(adapter.getCurrentUrl(), "/one");
  assert.deepEqual(engine.getHistory(), ["/", "/one"]);
  engine.dispose();
});

test("external back/forward events reconcile history and subscriptions clean up", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  await engine.navigate("/one");
  await engine.navigate("/two");
  let updates = 0;
  const off = engine.subscribe(() => { updates++; });
  adapter.external("/one");
  assert.deepEqual(engine.getHistory(), ["/", "/one"]);
  assert.ok(updates > 0);
  off(); off();
  const before = updates;
  adapter.external("/two");
  assert.equal(updates, before);
  engine.dispose();
  assert.equal(adapter.listenerCount(), 0);
});

test("restores only validated bounded same-origin history", async () => {
  const storage = new MemoryStorage();
  storage.setItem("navigo:history", JSON.stringify(["/one", "https://evil.example", "/two"]));
  const engine = new NavigationEngine({ origin: "https://example.com", storage, adapter: makeAdapter() });
  assert.deepEqual(engine.getHistory(), ["/one", "/two", "/"]);
  engine.dispose();
});

test("validates constructor options and disposes idempotently", () => {
  assert.throws(() => new NavigationEngine({ origin: "javascript:alert(1)" }), /origin/i);
  assert.throws(() => new NavigationEngine({ origin: "https://user:pass@example.com" }), /origin/i);
  assert.throws(() => new NavigationEngine({ origin: "https://example.com", basePath: "//evil" }), /basePath/i);
  assert.throws(() => new NavigationEngine({ origin: "https://example.com", maxHistoryEntries: 0 }), /limits/i);
  const engine = new NavigationEngine({ origin: "https://example.com" });
  engine.dispose(); engine.dispose();
  assert.throws(() => engine.getHistory(), /disposed/i);
});
