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

test("replacing or disposing an adapter releases its subscription and owned resources", () => {
  const calls = [];
  const createAdapter = name => {
    const adapter = makeAdapter();
    adapter.subscribe = () => () => calls.push([name, "unsubscribe"]);
    adapter.dispose = () => calls.push([name, "dispose"]);
    return adapter;
  };
  const first = createAdapter("first");
  const second = createAdapter("second");
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: first });
  engine.setAdapter(second);
  assert.deepEqual(calls, [["first", "unsubscribe"], ["first", "dispose"]]);
  engine.dispose();
  assert.deepEqual(calls, [
    ["first", "unsubscribe"],
    ["first", "dispose"],
    ["second", "unsubscribe"],
    ["second", "dispose"],
  ]);
});

test("external HTTP(S) navigation runs global hooks and uses hard adapter dispatch without internal history", async () => {
  const log = [];
  const adapter = makeAdapter(log);
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  let observed = "";
  let internalRuleRan = false;
  engine.beforeEach(({ to }) => { observed = to; return true; });
  engine.registerRule({ pattern: "/private/**", guard: () => { internalRuleRan = true; return false; } });
  const deniedByDefault = await engine.navigate("https://docs.example.org/guide?from=ping#intro");
  assert.equal(deniedByDefault.ok, false);
  assert.equal(deniedByDefault.reason, "invalid-target");
  const result = await engine.navigate("https://docs.example.org/guide?from=ping#intro", { external: true });
  assert.equal(result.ok, true);
  assert.equal(result.external, true);
  assert.equal(result.url, "https://docs.example.org/guide?from=ping#intro");
  assert.equal(observed, result.url);
  assert.equal(internalRuleRan, false);
  assert.equal(log[0].url, result.url);
  assert.equal(log[0].options.hard, true);
  assert.deepEqual(engine.getHistory(), ["/"]);
  assert.equal((await engine.navigate("https://docs.example.org/", { external: true, guard: false })).reason, "invalid-target");
  engine.dispose();
});

test("back and forward transitions re-run route guards and new navigation clears forward history", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  await engine.navigate("/one");
  await engine.navigate("/two");
  assert.equal((await engine.back()).ok, true);
  assert.equal(adapter.getCurrentUrl(), "/one");
  assert.equal((await engine.forward()).ok, true);
  assert.equal(adapter.getCurrentUrl(), "/two");
  assert.equal((await engine.back()).ok, true);
  await engine.navigate("/three");
  assert.equal((await engine.forward()).reason, "blocked");
  engine.dispose();
});

test("refresh and prefetch actions are delegated to the registered router adapter", async () => {
  const calls = [];
  const adapter = makeAdapter();
  adapter.refresh = async () => calls.push(["refresh"]);
  adapter.hardRefresh = async () => calls.push(["hardRefresh"]);
  adapter.prefetch = async url => calls.push(["prefetch", url]);
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  assert.equal(engine.prefetch("/reports?page=2"), true);
  assert.equal(engine.prefetch("https://outside.example/"), false);
  assert.equal(await engine.refresh(), true);
  assert.equal(await engine.hardRefresh(), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [["prefetch", "/reports?page=2"], ["refresh"], ["hardRefresh"]]);
  engine.dispose();
});

test("forward navigation re-evaluates the destination route guard", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  let checks = 0;
  engine.registerRule({
    pattern: "/restricted",
    guard: () => ++checks !== 2,
  });
  await engine.navigate("/one");
  await engine.navigate("/restricted");
  await engine.back();
  const denied = await engine.forward();
  assert.equal(denied.reason, "blocked");
  assert.equal(checks, 2);
  assert.equal(adapter.getCurrentUrl(), "/one");
  const allowed = await engine.forward();
  assert.equal(allowed.ok, true, JSON.stringify(allowed));
  assert.equal(checks, 3);
  assert.equal(adapter.getCurrentUrl(), "/restricted");
  engine.dispose();
});

test("transient state actions are validated and delegated without changing route history", async () => {
  const calls = [];
  const adapter = makeAdapter();
  adapter.pushState = (url, state) => calls.push(["pushState", url, state]);
  adapter.replaceState = (url, state) => calls.push(["replaceState", url, state]);
  adapter.back = () => calls.push(["back"]);
  adapter.forward = () => calls.push(["forward"]);
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });

  assert.equal(await engine.pushState({ quizBuilder: "marker" }), true);
  assert.equal(await engine.replaceState({ quizBuilder: "updated" }), true);
  assert.equal(await engine.historyBack(), true);
  assert.equal(await engine.historyForward(), true);
  assert.equal(await engine.pushState({ tooLarge: "x".repeat(17_000) }), false);
  assert.equal(await engine.pushState({ marker: true }, "https://outside.example/"), false);
  assert.deepEqual(calls.map(call => call[0]), ["pushState", "replaceState", "back", "forward"]);
  assert.deepEqual(engine.getHistory(), ["/"]);
  engine.dispose();
});

test("bulk route registration rolls back earlier rules if a later rule is invalid", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  assert.throws(() => engine.registerRules([
    { pattern: "/temporary", guard: () => false },
    { pattern: "/invalid/**/tail", guard: () => true },
  ]), /catch-all/i);
  assert.equal((await engine.navigate("/temporary")).ok, true);
  engine.dispose();
});

test("route policy registry is bounded and bulk overflow rolls back atomically", async () => {
  const engine = new NavigationEngine({
    origin: "https://example.com", adapter: makeAdapter(), maxRouteRules: 2,
  });
  engine.registerRule({ pattern: "/one", guard: () => true });
  assert.throws(() => engine.registerRules([
    { pattern: "/two", guard: () => true },
    { pattern: "/three", guard: () => true },
  ]), /limit reached/i);
  assert.equal((await engine.navigate("/two")).ok, true);
  assert.equal((await engine.navigate("/three")).ok, true);
  engine.registerRule({ pattern: "/two", guard: () => false });
  assert.equal((await engine.navigate("/two")).reason, "blocked");
  engine.dispose();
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

test("ad-hoc guards require an explicit true or same-origin redirect", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  assert.equal((await engine.navigate("/guarded", { guard: () => undefined })).reason, "blocked");
  assert.equal((await engine.navigate("/guarded", { guard: () => false })).reason, "blocked");
  assert.equal((await engine.navigate("/guarded", { guard: () => "https://evil.example" })).reason, "invalid-target");
  engine.dispose();
});

test("route policy registration during evaluation applies only to the next navigation", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  let installed = false;
  engine.registerRule({
    pattern: "/target",
    guard: () => {
      if (!installed) {
        installed = true;
        engine.registerRule({ pattern: "/target", guard: () => false });
      }
      return true;
    },
  });
  assert.equal((await engine.navigate("/target")).ok, true);
  assert.equal((await engine.navigate("/target")).reason, "blocked");
  engine.dispose();
});

test("listeners added during notification do not run in the same dispatch", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  let lateCalls = 0;
  let installed = false;
  engine.subscribe(() => {
    if (!installed) {
      installed = true;
      engine.subscribe(() => { lateCalls++; });
    }
  });
  await engine.navigate("/first");
  assert.equal(lateCalls, 0);
  await engine.navigate("/second");
  assert.equal(lateCalls, 1);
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

test("validates targets and bounded query params before guards or adapter execution", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  assert.equal((await engine.navigate("https://evil.example/path", { allowExternal: false })).reason, "invalid-target");
  assert.equal((await engine.navigate("/safe", { params: { q: "x".repeat(9000) } })).reason, "invalid-target");
  assert.equal(log.length, 0);
  engine.dispose();
});

test("follows same-origin route redirects and reports the redirect chain", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  engine.registerRule({ pattern: "/old", guard: () => "/new" });
  const result = await engine.navigate("/old");
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.redirectedFrom, ["/old"]);
  assert.deepEqual(log.map(item => item.url), ["/new"]);
  engine.dispose();
});

test("applies rule fallback and rejects redirect loops or external redirects", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  engine.registerRule({ pattern: "/private/**", guard: () => false, fallback: "/login?reason=private" });
  const result = await engine.navigate("/private/account");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.url, "/login?reason=private");
  assert.deepEqual(log.map(item => item.url), ["/login?reason=private"]);
  engine.clearRules();
  engine.registerRule({ pattern: "/a", guard: () => "/b" });
  engine.registerRule({ pattern: "/b", guard: () => "/a" });
  assert.equal((await engine.navigate("/a")).reason, "redirect-loop");
  engine.clearRules();
  engine.registerRule({ pattern: "/unsafe", guard: () => "https://evil.example/" });
  assert.equal((await engine.navigate("/unsafe")).reason, "invalid-target");
  engine.dispose();
});

test("guard timeout aborts cooperative work and caller cancellation settles promptly", async () => {
  const engine = new NavigationEngine({
    origin: "https://example.com", adapter: makeAdapter(), guardTimeoutMs: 10,
  });
  let receivedSignal;
  const timed = await engine.navigate("/slow", { guard: ({ signal }) => {
    receivedSignal = signal;
    return new Promise(() => {});
  } });
  assert.equal(timed.reason, "timeout");
  assert.equal(receivedSignal.aborted, true);

  const controller = new AbortController();
  const pending = engine.navigate("/cancel", { guard: ({ signal }) => new Promise(() => {}), signal: controller.signal });
  controller.abort("test cancellation");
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

test("base paths are validated, applied once and stripped for route matching", async () => {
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
  assert.throws(() => new NavigationEngine({ origin: "https://example.com", basePath: "//evil" }), /basePath/i);
  assert.throws(() => new NavigationEngine({ origin: "https://example.com", basePath: "/a/../b" }), /basePath/i);
});

test("back navigation replaces the current internal entry without duplicating history", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  await engine.navigate("/one");
  await engine.navigate("/two");
  assert.equal(engine.canGoBack(), true);
  assert.deepEqual(engine.getHistory(), ["/", "/one", "/two"]);
  assert.equal((await engine.back()).ok, true);
  assert.equal(adapter.getCurrentUrl(), "/one");
  assert.deepEqual(engine.getHistory(), ["/", "/one"]);
  engine.dispose();
});

test("blocked back navigation leaves the history stack unchanged", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  await engine.navigate("/one");
  await engine.navigate("/two");
  engine.registerRule({ pattern: "/one", guard: () => false });
  const before = engine.getHistory();
  const result = await engine.back();
  assert.equal(result.reason, "blocked");
  assert.deepEqual(engine.getHistory(), before);
  assert.equal(adapter.getCurrentUrl(), "/two");
  engine.dispose();
});

test("registered route policies are isolated from caller mutation", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  const rule = { pattern: "/private", guard: () => false };
  engine.registerRule(rule);
  rule.pattern = "/public";
  rule.guard = () => true;
  assert.equal((await engine.navigate("/private")).reason, "blocked");
  assert.equal((await engine.navigate("/public")).ok, true);
  engine.dispose();
});

test("external back/forward events reconcile history and adapter listeners clean up", async () => {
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

test("adapter timeout releases the commit queue for a later navigation", async () => {
  let current = "/";
  const adapter = {
    getCurrentUrl: () => current,
    navigate: async url => {
      if (url === "/hang") return new Promise(() => {});
      current = url;
    },
  };
  const engine = new NavigationEngine({ origin: "https://example.com", adapter, navigationTimeoutMs: 15 });
  assert.equal((await engine.navigate("/hang")).reason, "timeout");
  assert.equal((await engine.navigate("/after-timeout")).ok, true);
  assert.equal(current, "/after-timeout");
  engine.dispose();
});

test("superseding an adapter that ignores AbortSignal does not block a later commit", async () => {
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
  const engine = new NavigationEngine({ origin: "https://example.com", adapter, navigationTimeoutMs: 1000 });
  const first = engine.navigate("/never-finishes");
  await hasStarted;
  const second = engine.navigate("/latest");
  assert.equal((await first).reason, "cancelled");
  assert.equal((await second).ok, true);
  assert.equal(current, "/latest");
  engine.dispose();
});

test("post-navigation observers cannot hang an already committed navigation", async () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(), guardTimeoutMs: 5 });
  engine.afterEach(() => new Promise(() => {}));
  const result = await engine.navigate("/committed");
  assert.equal(result.ok, true);
  assert.deepEqual(engine.getHistory(), ["/", "/committed"]);
  engine.dispose();
});

test("constructor validation and disposal are deterministic", () => {
  assert.throws(() => new NavigationEngine({ origin: "javascript:alert(1)" }), /origin/i);
  assert.throws(() => new NavigationEngine({ origin: "https://user:pass@example.com" }), /origin/i);
  assert.throws(() => new NavigationEngine({ origin: "https://example.com", maxHistoryEntries: 0 }), /limits/i);
  const engine = new NavigationEngine({ origin: "https://example.com" });
  engine.dispose();
  assert.equal(engine.getSnapshot().disposed, true);
  assert.throws(() => engine.getHistory(), /disposed/i);
});


test("honors configured URL length limits above the safe default", async () => {
  const log = [];
  const engine = new NavigationEngine({
    origin: "https://example.com",
    adapter: makeAdapter(log),
    maxUrlLength: 12000,
  });
  const longPath = "/" + "x".repeat(9000);
  const result = await engine.navigate(longPath);
  assert.equal(result.ok, true);
  assert.equal(log[0].url, longPath);
  engine.dispose();
});


test("route registration rejects malformed wildcard and parameter patterns", () => {
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter() });
  for (const pattern of ["/files/**/edit", "/files/*tail", "/users/:id/:id", "/users/:__proto__", "//external/path"]) {
    assert.throws(() => engine.registerRule({ pattern, guard: () => true }), /route|pattern/i, pattern);
  }
  engine.dispose();
});

test("adapter and navigation limits reject malformed runtime options", () => {
  const engine = new NavigationEngine({ origin: "https://example.com" });
  assert.throws(() => engine.setAdapter({ getCurrentUrl: () => "/" }), /adapter/i);
  engine.dispose();
});


test("adapter replacement is transactional when subscription setup fails", async () => {
  const original = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: original });
  assert.throws(() => engine.setAdapter({
    getCurrentUrl: () => "/broken",
    navigate: () => {},
    subscribe: () => { throw new Error("subscription failed"); },
  }), /subscription failed/);
  assert.equal((await engine.navigate("/still-original")).ok, true);
  assert.equal(original.getCurrentUrl(), "/still-original");
  assert.throws(() => engine.setAdapter({
    getCurrentUrl: () => "/broken",
    navigate: () => {},
    subscribe: () => "not-a-cleanup",
  }), /cleanup function/);
  engine.dispose();
});

test("replacing an adapter cancels its pending navigation and uses the new adapter", async () => {
  let started;
  const hasStarted = new Promise(resolve => { started = resolve; });
  const oldAdapter = {
    getCurrentUrl: () => "/",
    navigate: async () => { started(); return new Promise(() => {}); },
  };
  const newAdapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: oldAdapter, navigationTimeoutMs: 1000 });
  const pending = engine.navigate("/old-adapter");
  await hasStarted;
  engine.setAdapter(newAdapter);
  assert.equal((await pending).reason, "cancelled");
  assert.equal((await engine.navigate("/new-adapter")).ok, true);
  assert.equal(newAdapter.getCurrentUrl(), "/new-adapter");
  engine.dispose();
});


test("passes hard-navigation and scroll preferences to platform adapters", async () => {
  const log = [];
  const engine = new NavigationEngine({
    origin: "https://example.com",
    adapter: makeAdapter(log),
  });
  const result = await engine.navigate("/document", { hard: true, scroll: false });
  assert.equal(result.ok, true);
  assert.equal(log[0].options.hard, true);
  assert.equal(log[0].options.scroll, false);
  engine.dispose();
});

test("session history and snapshots strip one-time credentials from query and fragments", async () => {
  const adapter = makeAdapter();
  const engine = new NavigationEngine({ origin: "https://example.com", adapter });
  const result = await engine.navigate("/callback?code=one-time&state=csrf&tab=profile#access_token=secret&section=home");
  assert.equal(result.ok, true);
  assert.deepEqual(engine.getHistory(), ["/", "/callback?tab=profile#section=home"]);
  assert.equal(engine.getSnapshot().currentUrl, "/callback?tab=profile#section=home");
  engine.dispose();
});

test("browser history state is cloned, bounded and rejects credential material", async () => {
  const log = [];
  const engine = new NavigationEngine({ origin: "https://example.com", adapter: makeAdapter(log) });
  assert.equal((await engine.navigate("/safe", { state: { accessToken: "secret" } })).reason, "invalid-target");
  assert.equal(log.length, 0);
  const state = { tab: "details", page: 2 };
  assert.equal((await engine.navigate("/safe", { state })).ok, true);
  assert.deepEqual(log[0].options.state, state);
  assert.notEqual(log[0].options.state, state);
  assert.equal((await engine.navigate("/large", { state: { payload: "x".repeat(17000) } })).reason, "invalid-target");
  engine.dispose();
});
