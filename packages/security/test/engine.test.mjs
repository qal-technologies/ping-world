import test from "node:test";
import assert from "node:assert/strict";
import { SecurityEngine } from "../dist/index.js";

test("registers reusable adapters and evaluates application-defined policies", async () => {
  const engine = new SecurityEngine({ sessionId: "session-a" });
  let emitted;
  engine.registerAdapter({
    id: "lifecycle",
    capabilities: ["app.visibility"],
    connect(emit) { emitted = emit; return () => { emitted = undefined; }; },
  });
  engine.registerRule({
    id: "visibility",
    matches: event => event.type === "hidden",
    evaluate: () => ({ outcome: "warn", reason: "Visibility changed." }),
  });
  await engine.start();
  emitted({ type: "hidden", source: "lifecycle", severity: "low" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(engine.getEvents().length, 1);
  assert.equal(engine.getSnapshot().running, true);
  await engine.stop();
  assert.equal(engine.getSnapshot().running, false);
  assert.equal(emitted, undefined);
  await engine.dispose();
});

test("isolates adapter failures and continues starting healthy adapters", async () => {
  const engine = new SecurityEngine({ sessionId: "session-b" });
  let healthyStarted = false;
  engine.registerAdapter({ id: "broken", capabilities: [], connect() { throw new Error("offline"); } });
  engine.registerAdapter({ id: "healthy", capabilities: ["healthy"], connect() { healthyStarted = true; } });
  await engine.start();
  assert.equal(healthyStarted, true);
  assert.equal(engine.getEvents()[0]?.type, "adapter-error");
  await engine.dispose();
});

test("bounds retained events and preserves increasing sequence numbers", async () => {
  const engine = new SecurityEngine({ sessionId: "session-c", maxEvents: 2 });
  await engine.report({ type: "one", source: "test", severity: "info" });
  await engine.report({ type: "two", source: "test", severity: "info" });
  await engine.report({ type: "three", source: "test", severity: "info" });
  assert.deepEqual(engine.getEvents().map(event => event.type), ["two", "three"]);
  assert.deepEqual(engine.getEvents().map(event => event.sequence), [2, 3]);
  await engine.dispose();
});

test("policy exceptions fail closed without crashing event delivery", async () => {
  const engine = new SecurityEngine({ sessionId: "session-d" });
  engine.registerRule({
    id: "unstable",
    matches: () => true,
    evaluate: () => { throw new Error("policy unavailable"); },
  });
  const decision = await engine.report({ type: "probe", source: "test", severity: "medium" });
  assert.equal(decision.outcome, "block");
  await engine.dispose();
});

test("rejects duplicate adapters, malformed signals and use after disposal", async () => {
  const engine = new SecurityEngine({ sessionId: "session-e" });
  const adapter = { id: "same", capabilities: [], connect() {} };
  engine.registerAdapter(adapter);
  assert.throws(() => engine.registerAdapter(adapter), /already registered/);
  await assert.rejects(engine.report({ type: "", source: "test", severity: "low" }), /Invalid security signal/);
  await engine.dispose();
  assert.throws(() => engine.getEvents(), /disposed/);
});

test("a high-priority matching rule wins deterministically", async () => {
  const engine = new SecurityEngine({ sessionId: "session-f" });
  engine.registerRule({
    id: "low", priority: 1, matches: () => true,
    evaluate: () => ({ outcome: "observe", reason: "low" }),
  });
  engine.registerRule({
    id: "high", priority: 20, matches: () => true,
    evaluate: () => ({ outcome: "block", reason: "high" }),
  });
  const result = await engine.report({ type: "test", source: "test", severity: "high" });
  assert.equal(result.outcome, "block");
  assert.equal(result.ruleId, "high");
  await engine.dispose();
});

test("stop cancels a pending adapter connection without waiting forever", async () => {
  const engine = new SecurityEngine({ sessionId: "session-g" });
  engine.registerAdapter({
    id: "slow-connect",
    capabilities: ["slow"],
    connect() { return new Promise(() => {}); },
  });
  const starting = engine.start();
  await engine.stop();
  await starting;
  assert.equal(engine.getSnapshot().running, false);
  await engine.dispose();
});

test("late adapter startup cleanup runs after the engine has stopped", async () => {
  const engine = new SecurityEngine({ sessionId: "session-h" });
  let finishConnect;
  let cleaned = false;
  engine.registerAdapter({
    id: "late-connect",
    capabilities: ["late"],
    connect() {
      return new Promise(resolve => { finishConnect = () => resolve(() => { cleaned = true; }); });
    },
  });
  const starting = engine.start();
  await engine.stop();
  finishConnect();
  await starting;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(cleaned, true);
  await engine.dispose();
});

test("rejects oversized or non-primitive event metadata", async () => {
  const engine = new SecurityEngine({ sessionId: "session-i" });
  await assert.rejects(
    engine.report({ type: "bad", source: "test", severity: "low", details: { nested: { secret: "value" } } }),
    /bounded primitive/,
  );
  await assert.rejects(
    engine.report({ type: "bad", source: "test", severity: "low", details: Object.fromEntries(
      Array.from({ length: 33 }, (_, index) => [String(index), index]),
    ) }),
    /at most 32/,
  );
  await engine.dispose();
});

test("aborts policy work when its evaluation deadline expires", async () => {
  const engine = new SecurityEngine({ sessionId: "session-j", evaluationTimeoutMs: 5 });
  let policySignal;
  engine.registerRule({
    id: "slow-policy",
    matches: () => true,
    evaluate: ({ signal }) => {
      policySignal = signal;
      return new Promise(() => {});
    },
  });
  const result = await engine.report({ type: "slow", source: "test", severity: "medium" });
  assert.equal(result.outcome, "block");
  assert.equal(policySignal.aborted, true);
  await engine.dispose();
});

test("registered adapters and rules are isolated from caller mutation", async () => {
  const engine = new SecurityEngine({ sessionId: "session-k" });
  let starts = 0;
  const adapter = { id: "stable-adapter", capabilities: ["original"], connect() { starts++; } };
  const rule = {
    id: "stable-rule",
    priority: 10,
    matches: event => event.type === "original",
    evaluate: () => ({ outcome: "block", reason: "original policy" }),
  };
  engine.registerAdapter(adapter);
  engine.registerRule(rule);
  adapter.id = "mutated-adapter";
  adapter.capabilities.push("mutated");
  adapter.connect = () => { starts += 100; };
  rule.id = "mutated-rule";
  rule.priority = -10;
  rule.matches = () => false;
  rule.evaluate = () => ({ outcome: "allow", reason: "mutated policy" });
  await engine.start();
  assert.equal(starts, 1);
  const result = await engine.report({ type: "original", source: "test", severity: "high" });
  assert.equal(result.outcome, "block");
  assert.equal(result.ruleId, "stable-rule");
  await engine.dispose();
});

test("updates and removes policies at runtime without changing an in-flight snapshot", async () => {
  const engine = new SecurityEngine({ sessionId: "session-l" });
  let release;
  engine.registerRule({
    id: "runtime-rule",
    matches: () => true,
    evaluate: () => new Promise(resolve => { release = () => resolve({ outcome: "observe", reason: "captured policy" }); }),
  });
  const inFlight = engine.report({ type: "one", source: "test", severity: "low" });
  await new Promise(resolve => setImmediate(resolve));
  engine.registerRule({
    id: "runtime-rule",
    matches: () => true,
    evaluate: () => ({ outcome: "block", reason: "updated policy" }),
  });
  release();
  assert.equal((await inFlight).outcome, "observe");
  assert.equal((await engine.report({ type: "two", source: "test", severity: "low" })).outcome, "block");
  assert.equal(engine.unregisterRule("runtime-rule"), true);
  assert.equal((await engine.report({ type: "three", source: "test", severity: "low" })).outcome, "observe");
  await engine.dispose();
});

test("adapter removal is rejected while running and allowed after stop", async () => {
  const engine = new SecurityEngine({ sessionId: "session-m" });
  engine.registerAdapter({ id: "replaceable", capabilities: [], connect() {} });
  await engine.start();
  assert.throws(() => engine.unregisterAdapter("replaceable"), /Stop the engine/);
  await engine.stop();
  assert.equal(engine.unregisterAdapter("replaceable"), true);
  assert.equal(engine.getSnapshot().adapterCount, 0);
  await engine.dispose();
});

test("stopping the engine aborts in-flight policy evaluation and fails closed", async () => {
  const engine = new SecurityEngine({ sessionId: "session-n" });
  let receivedSignal;
  engine.registerRule({
    id: "pending-policy",
    matches: () => true,
    evaluate: ({ signal }) => {
      receivedSignal = signal;
      return new Promise(() => {});
    },
  });
  const pending = engine.report({ type: "pending", source: "test", severity: "high" });
  await new Promise(resolve => setImmediate(resolve));
  await engine.stop();
  const decision = await pending;
  assert.equal(receivedSignal.aborted, true);
  assert.equal(decision.outcome, "block");
  await engine.dispose();
});

test("event normalization ignores undeclared fields and rejects sensitive metadata keys", async () => {
  const engine = new SecurityEngine({ sessionId: "privacy-session" });
  const signal = {
    type: "focus-change",
    source: "browser",
    severity: "low",
    password: "must-not-be-retained",
    details: { route: "/quiz" },
  };
  const eventPromise = engine.report(signal);
  const decision = await eventPromise;
  assert.equal(decision.outcome, "observe");
  const [event] = engine.getEvents();
  assert.equal("password" in event, false);
  assert.deepEqual(Object.keys(event).sort(), [
    "details", "id", "occurredAt", "receivedAt", "sequence", "sessionId", "severity", "source", "type",
  ]);
  await assert.rejects(
    engine.report({ type: "clipboard", source: "browser", severity: "medium", details: { clipboardText: "private" } }),
    /credentials or private content/,
  );
  await engine.dispose();
});
