const test = require("node:test");
const assert = require("node:assert/strict");
const {
  recommendRelatedTools,
  normalizePreferences,
  DEFAULT_PREFERENCES,
  createRuntimeCapabilities,
  RequestQueue,
  createScopedContextStore,
  createAccountScopeId,
  createScopedStorageKey,
} = require("../../../.pw-core-tests/core/src/index.js");

const tools = [
  { id: "text", title: "Text Editor", description: "Write and edit documents", category: "Content", tag: "Text", keywords: ["writing"], platforms: { web: "available", desktop: "planned", mobile: "planned" }, relatedToolIds: ["word"] },
  { id: "word", title: "Word Counter", description: "Analyze words and reading time", category: "Content", tag: "Text", keywords: ["writing", "analysis"], platforms: { web: "available", desktop: "available", mobile: "planned" } },
  { id: "email", title: "Email Builder", description: "Compose HTML email content", category: "Content", tag: "Email", platforms: { web: "available", desktop: "available", mobile: "available" } },
  { id: "qr", title: "QR Generator", description: "Create QR codes", category: "Utility", tag: "QR", platforms: { web: "available", desktop: "unavailable", mobile: "available" } },
];

test("recommendations exclude current and unavailable tools and rank curated links first", () => {
  const result = recommendRelatedTools(tools, { currentToolId: "text", platform: "web", limit: 3 });
  assert.equal(result[0].tool.id, "word");
  assert.equal(result.some((item) => item.tool.id === "text"), false);
  assert.equal(result.some((item) => item.tool.id === "qr"), false);
});

test("recommendations respect platform readiness and beta opt-in", () => {
  assert.equal(recommendRelatedTools(tools, { currentToolId: "text", platform: "desktop" }).some((item) => item.tool.id === "word"), true);
  assert.equal(recommendRelatedTools(tools, { currentToolId: "text", platform: "mobile" }).some((item) => item.tool.id === "word"), false);
});

test("preference normalization rejects invalid values and preserves safe defaults", () => {
  const normalized = normalizePreferences({
    appearance: { theme: "neon", motion: "reduced" },
    feedback: { soundEnabled: true, hapticsEnabled: "yes" },
    privacy: { usageAnalytics: true, injected: true },
    unexpected: "ignored",
  });
  assert.equal(normalized.appearance.theme, "system");
  assert.equal(normalized.appearance.motion, "reduced");
  assert.equal(normalized.feedback.soundEnabled, true);
  assert.equal(normalized.feedback.hapticsEnabled, DEFAULT_PREFERENCES.feedback.hapticsEnabled);
  assert.equal(normalized.privacy.preferLocalProcessing, true);
  assert.equal(normalized.privacy.usageAnalytics, true);
  assert.equal("injected" in normalized.privacy, false);
});

test("runtime snapshots create isolated capability and input sets with safe defaults", () => {
  const snapshot = createRuntimeCapabilities({
    platform: "web",
    available: ["worker", "secure-crypto"],
    input: ["pointer", "keyboard"],
    reducedMotion: true,
  });
  assert.equal(snapshot.available.has("worker"), true);
  assert.equal(snapshot.input.has("keyboard"), true);
  assert.equal(snapshot.reducedMotion, true);
  assert.equal(snapshot.reducedTransparency, false);
  assert.equal(snapshot.memoryClass, "standard");
});

test("request queue serializes decisions and settles each promise once", async () => {
  const queue = new RequestQueue(() => "cancelled");
  const first = queue.enqueue({ label: "first" });
  const second = queue.enqueue({ label: "second" });
  const firstSnapshot = queue.getSnapshot();
  assert.equal(firstSnapshot.options.label, "first");
  assert.equal(queue.settle("accepted"), true);
  assert.equal(await first, "accepted");
  assert.equal(queue.getSnapshot().options.label, "second");
  assert.equal(queue.settle("declined"), true);
  assert.equal(await second, "declined");
  assert.equal(queue.settle("ignored"), false);
});

test("request queue disposal settles active and pending requests and rejects new work safely", async () => {
  const queue = new RequestQueue(() => "cancelled");
  const active = queue.enqueue({ label: "active" });
  const pending = queue.enqueue({ label: "pending" });
  queue.dispose();
  assert.equal(await active, "cancelled");
  assert.equal(await pending, "cancelled");
  assert.equal(await queue.enqueue({ label: "after-dispose" }), "cancelled");
  assert.equal(queue.getSnapshot(), null);
});


test("scoped context stores isolate independent account scopes", () => {
  const first = createScopedContextStore("account:user-a", {
    auth: { userId: "user-a" },
    composer: { draft: "private draft A" },
  });
  const second = createScopedContextStore("account:user-b", {
    auth: { userId: "user-b" },
  });

  assert.equal(first.scopeId, "account:user-a");
  assert.equal(first.getSnapshot("auth").userId, "user-a");
  assert.equal(second.getSnapshot("auth").userId, "user-b");
  assert.equal(second.getSnapshot("composer"), undefined);
  assert.notEqual(first.getStateSnapshot(), second.getStateSnapshot());
});

test("context namespace subscriptions only receive their own changes", () => {
  const store = createScopedContextStore("guest", {
    auth: { ready: false },
    quiz: { count: 0 },
  });
  let authChanges = 0;
  let quizChanges = 0;
  let allChanges = 0;

  const stopAuth = store.subscribe("auth", () => authChanges++);
  const stopQuiz = store.subscribe("quiz", () => quizChanges++);
  const stopAll = store.subscribeAll(() => allChanges++);

  store.set("auth", { ready: true });
  assert.equal(authChanges, 1);
  assert.equal(quizChanges, 0);
  assert.equal(allChanges, 1);

  stopAuth();
  stopQuiz();
  stopAll();
  store.set("quiz", { count: 1 });
  assert.equal(authChanges, 1);
  assert.equal(quizChanges, 0);
  assert.equal(allChanges, 1);
});

test("context transactions commit atomically and notify once", () => {
  const store = createScopedContextStore("account:atomic", {
    auth: { userId: "old" },
    quiz: { active: false },
  });
  const observed = [];

  store.subscribe("auth", () => {
    observed.push({
      userId: store.getSnapshot("auth").userId,
      quizActive: store.getSnapshot("quiz").active,
    });
  });

  store.transaction((transaction) => {
    transaction.set("auth", { userId: "new" });
    transaction.update("quiz", (current) => ({ ...current, active: true }));
  });

  assert.deepEqual(observed, [{ userId: "new", quizActive: true }]);
  assert.equal(store.version, 1);
});

test("context store avoids notifications for identical values and supports namespace clearing", () => {
  const auth = { userId: "same" };
  const store = createScopedContextStore("account:stable", { auth });
  let notifications = 0;
  store.subscribe("auth", () => notifications++);

  store.set("auth", auth);
  assert.equal(store.version, 0);
  assert.equal(notifications, 0);

  store.clear("auth");
  assert.equal(store.getSnapshot("auth"), undefined);
  assert.equal(store.version, 1);
  assert.equal(notifications, 1);
});

test("failed context transactions roll back without publishing partial state", () => {
  const store = createScopedContextStore("account:rollback", {
    auth: { userId: "original" },
    quiz: { active: false },
  });
  let notifications = 0;
  store.subscribeAll(() => notifications++);

  assert.throws(() => {
    store.transaction((transaction) => {
      transaction.set("auth", { userId: "changed" });
      throw new Error("abort");
    });
  }, /abort/);

  assert.equal(store.getSnapshot("auth").userId, "original");
  assert.equal(store.version, 0);
  assert.equal(notifications, 0);
});

test("context store disposal releases subscriptions and rejects further writes", () => {
  const store = createScopedContextStore("account:dispose", {
    auth: { userId: "user" },
  });
  let notifications = 0;
  store.subscribeAll(() => notifications++);
  store.dispose();
  store.dispose();

  assert.equal(store.getStateSnapshot() && Object.keys(store.getStateSnapshot()).length, 0);
  assert.throws(() => store.set("auth", { userId: "again" }), /disposed/);
  assert.equal(notifications, 0);
});

test("account scope and local storage key helpers reject invalid identifiers", () => {
  assert.equal(createAccountScopeId("  user-1  "), "account:user-1");
  assert.equal(createAccountScopeId(null), "guest");
  assert.equal(
    createScopedStorageKey("account:user-1", "composer:draft"),
    "pw:scope:account%3Auser-1:composer%3Adraft",
  );
  assert.throws(() => createScopedStorageKey("guest", ""), /storage key/);
  assert.throws(() => createScopedContextStore(" "), /scope ID/);
});
