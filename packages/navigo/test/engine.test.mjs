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
