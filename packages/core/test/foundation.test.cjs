const test = require("node:test");
const assert = require("node:assert/strict");
const {
  recommendRelatedTools,
  normalizePreferences,
  DEFAULT_PREFERENCES,
  createRuntimeCapabilities,
  RequestQueue,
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
