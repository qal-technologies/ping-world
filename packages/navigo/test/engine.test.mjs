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


test("follows safe route guard redirects and rule fallbacks", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  engine.registerRule({ pattern: "/private/**", guard: () => false, fallback: "/login?reason=private" });
  const result = await engine.navigate("/private/account");
  assert.equal(result.ok, true);
  assert.equal(result.url, "/login?reason=private");
  assert.deepEqual(log.map(item => item.url), ["/login?reason=private"]);
  engine.dispose();
});

test("rejects redirect loops and unsafe redirect destinations", async () => {
  const log = [];
  const loop = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  loop.registerRule({ pattern: "/a", guard: () => "/b" });
  loop.registerRule({ pattern: "/b", guard: () => "/a" });
  assert.equal((await loop.navigate("/a")).reason, "redirect-loop");
  assert.equal(log.length, 0);
  loop.dispose();

  const unsafe = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  unsafe.registerRule({ pattern: "/private", guard: () => "https://evil.example/" });
  assert.equal((await unsafe.navigate("/private")).reason, "invalid-target");
  assert.equal(log.length, 0);
  unsafe.dispose();
});

test("ad-hoc guard exceptions return a controlled blocked result", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  const result = await engine.navigate("/private", { guard: async () => { throw new Error("guard failure"); } });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "blocked");
  engine.dispose();
});

test("guard timeouts and caller cancellation settle without navigation", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(), guardTimeoutMs: 5 });
  const timed = await engine.navigate("/slow", { guard: () => new Promise(() => {}) });
  assert.equal(timed.reason, "timeout");

  const controller = new AbortController();
  const pending = engine.navigate("/cancel", { guard: () => new Promise(() => {}), signal: controller.signal });
  controller.abort("test cancellation");
  assert.equal((await pending).reason, "cancelled");
  engine.dispose();
});

test("serializes adapter commits when a newer navigation supersedes an in-flight one", async () => {
  let current = "/";
  let releaseFirst;
  const log = [];
  const engine = new NavigationEngine({
    origin: "https://example.com",
    adapter: {
      getCurrentUrl: () => current,
      navigate: async (url) => {
        log.push("start:" + url);
        if (url === "/first") {
          await new Promise(resolve => { releaseFirst = resolve; });
        }
        current = url;
        log.push("end:" + url);
      },
    },
  });

  const first = engine.navigate("/first");
  await new Promise(resolve => setImmediate(resolve));
  const second = engine.navigate("/second");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(log.includes("start:/second"), false);
  releaseFirst();
  assert.equal((await first).ok, true);
  assert.equal((await second).ok, true);
  assert.deepEqual(log, ["start:/first", "end:/first", "start:/second", "end:/second"]);
  assert.deepEqual(engine.getHistory(), ["/", "/first", "/second"]);
  engine.dispose();
});

test("restores persisted history, supports back navigation and external popstate updates", async () => {
  const storage = new MemoryStorage();
  let current = "/";
  const listeners = new Set();
  const makeAdapter = () => ({
    getCurrentUrl: () => current,
    navigate: async (url) => { current = url; },
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
  });
  const first = new NavigationEngine({ origin: "https://example.com", storage, adapter: makeAdapter() });
  await first.navigate("/a");
  await first.navigate("/b");
  assert.equal(first.canGoBack(), true);
  first.dispose();

  const restored = new NavigationEngine({ origin: "https://example.com", storage, adapter: makeAdapter() });
  assert.deepEqual(restored.getHistory(), ["/", "/a", "/b"]);
  assert.equal((await restored.back()).url, "/a");
  assert.deepEqual(restored.getHistory(), ["/", "/a"]);
  current = "/";
  for (const listener of listeners) listener("/");
  assert.deepEqual(restored.getHistory(), ["/"]);
  restored.dispose();
  assert.equal(listeners.size, 0);
});

test("applies a configured base path once and matches guards against app-relative routes", async () => {
  const log = [];
  const engine = new NavigationEngine({
    origin: "https://example.com",
    basePath: "/console",
    adapter: makeAdapter(log),
  });
  let matchedId;
  engine.registerRule({
    pattern: "/users/:id",
    guard: ({ params }) => { matchedId = params.id; return true; },
  });
  const result = await engine.navigate("/users/42");
  assert.equal(result.ok, true);
  assert.equal(result.url, "/console/users/42");
  assert.equal(matchedId, "42");
  assert.equal(engine.resolve("/console/users/42"), "/console/users/42");
  engine.dispose();
});


test("times out cooperative guards with an aborted signal", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(), guardTimeoutMs: 5 });
  let receivedSignal;
  const result = await engine.navigate("/slow", {
    guard: ({ signal }) => {
      receivedSignal = signal;
      return new Promise(() => {});
    },
  });
  assert.equal(result.reason, "timeout");
  assert.equal(receivedSignal.aborted, true);
  engine.dispose();
});

test("post-navigation observers cannot hang a completed navigation", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(), guardTimeoutMs: 5 });
  engine.afterEach(() => new Promise(() => {}));
  const result = await engine.navigate("/committed");
  assert.equal(result.ok, true);
  assert.equal(result.url, "/committed");
  assert.deepEqual(engine.getHistory(), ["/", "/committed"]);
  engine.dispose();
});


test("adapter timeouts release the commit queue for subsequent navigation", async () => {
  let current = "/";
  const adapter = {
    getCurrentUrl: () => current,
    navigate: async url => {
      if (url === "/hang") return new Promise(() => {});
      current = url;
    },
  };
  const engine = new NavigationEngine({
    origin: "https://example.com",
    adapter,
    navigationTimeoutMs: 15,
  });
  assert.equal((await engine.navigate("/hang")).reason, "timeout");
  assert.equal((await engine.navigate("/after-timeout")).ok, true);
  assert.equal(current, "/after-timeout");
  engine.dispose();
});

test("superseding an adapter that ignores AbortSignal does not block the next commit", async () => {
  let current = "/";
  let started;
  const hasStarted = new Promise(resolve => { started = resolve; });
  const adapter = {
    getCurrentUrl: () => current,
    navigate: async url => {
      if (url === "/never-finishes") {
        started();
        return new Promise(() => {});
      }
      current = url;
    },
  };
  const engine = new NavigationEngine({
    origin: "https://example.com",
    adapter,
    navigationTimeoutMs: 1000,
  });
  const first = engine.navigate("/never-finishes");
  await hasStarted;
  const second = engine.navigate("/latest");
  assert.equal((await first).reason, "cancelled");
  assert.equal((await second).ok, true);
  assert.equal(current, "/latest");
  engine.dispose();
});

test("ad-hoc guards must explicitly return true or a redirect", async () => {
  const engine = new NavigationEngine({
    origin: "https://example.com",
    adapter: makeAdapter(),
  });
  const unsafeGuard = (() => undefined);
  assert.equal((await engine.navigate("/guarded", { guard: unsafeGuard })).reason, "blocked");
  engine.dispose();
});

test("dispose tolerates adapter unsubscribe failures", () => {
  const engine = new NavigationEngine({
    origin: "https://example.com",
    adapter: {
      getCurrentUrl: () => "/",
      navigate: () => {},
      subscribe: () => () => { throw new Error("cleanup failed"); },
    },
  });
  assert.doesNotThrow(() => engine.dispose());
});
