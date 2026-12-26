const test = require("node:test");
const assert = require("node:assert/strict");
const {
  matchCapabilities,
  resolveImplementation,
  resolveAdaptiveLayout,
  mapConcurrent,
  createFileAbortError,
  throwIfFileOperationAborted,
  sanitizeExportFileName,
  generateSecureRandomString,
  generateSecurePassword,
  analyzeText,
} = require("../../../.pw-core-tests/core/src/index.js");

const mobileRuntime = {
  platform: "mobile",
  available: new Set(["file.read", "media.image"]),
  reducedMotion: false,
  reducedTransparency: false,
  memoryClass: "standard",
  input: new Set(["touch"]),
};

test("capability matching checks allOf, anyOf and noneOf", () => {
  assert.equal(matchCapabilities(mobileRuntime, { allOf: ["file.read"] }).supported, true);
  assert.equal(matchCapabilities(mobileRuntime, { anyOf: ["camera", "media.image"] }).supported, true);
  assert.equal(matchCapabilities(mobileRuntime, { noneOf: ["file.read"] }).supported, false);
  const missing = matchCapabilities(mobileRuntime, { anyOf: ["camera", "microphone"] });
  assert.equal(missing.supported, false);
  assert.deepEqual(missing.missing, ["camera", "microphone"]);
});

test("implementation resolver selects the highest-priority compatible implementation", () => {
  const selected = resolveImplementation(mobileRuntime, [
    { id: "fallback", priority: 1, implementation: "fallback" },
    { id: "native-image", priority: 10, requirement: { allOf: ["media.image"] }, implementation: "native" },
    { id: "camera", priority: 99, requirement: { allOf: ["camera"] }, implementation: "camera" },
  ]);
  assert.equal(selected?.id, "native-image");
});

test("adaptive layout follows viewport width and touch capability", () => {
  const phone = resolveAdaptiveLayout({ width: 375, height: 812 }, mobileRuntime);
  assert.equal(phone.navigation, "bottom-tabs");
  assert.equal(phone.columns, 1);
  assert.equal(phone.orientation, "portrait");

  const desktop = resolveAdaptiveLayout({
    width: 1440,
    height: 900,
  }, {
    ...mobileRuntime,
    platform: "desktop",
    input: new Set(["pointer", "keyboard"]),
  });
  assert.equal(desktop.navigation, "sidebar");
  assert.equal(desktop.columns, 3);
  assert.equal(desktop.orientation, "landscape");
});

test("mapConcurrent preserves result order and never exceeds its concurrency limit", async () => {
  let active = 0;
  let peak = 0;
  const results = await mapConcurrent([30, 5, 15, 1], async (delay) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, delay));
    active -= 1;
    return delay * 2;
  }, { concurrency: 2, taskId: "test" });

  assert.deepEqual(results, [60, 10, 30, 2]);
  assert.equal(peak, 2);
});

test("mapConcurrent does not start work when the caller has already cancelled", async () => {
  const controller = new AbortController();
  controller.abort();
  let started = 0;

  await assert.rejects(
    mapConcurrent([1, 2, 3], async () => {
      started += 1;
      return true;
    }, { signal: controller.signal }),
    { name: "AbortError" },
  );
  assert.equal(started, 0);
});

test("mapConcurrent aborts active workers and stops scheduling after a failure", async () => {
  const started = [];
  await assert.rejects(
    mapConcurrent([0, 1, 2, 3], async (value, _index, context) => {
      started.push(value);
      if (value === 0) throw new Error("worker failed");
      await new Promise((resolve, reject) => {
        context.signal.addEventListener("abort", () => reject(context.signal.reason), { once: true });
      });
      return value;
    }, { concurrency: 2 }),
    /worker failed/,
  );
  assert.deepEqual(started.sort(), [0, 1]);
});

test("shared file utilities sanitize names and normalize aborts", () => {
  assert.equal(sanitizeExportFileName("../../unsafe:name?.pdf"), ".._.._unsafe_name_.pdf");
  assert.equal(sanitizeExportFileName("  "), "ping-world-export.bin");
  const controller = new AbortController();
  controller.abort();
  assert.throws(() => throwIfFileOperationAborted(controller.signal), { name: "AbortError" });
  assert.equal(createFileAbortError().name, "AbortError");
});

test("secure random strings reject biased bytes and stay inside the requested alphabet", () => {
  const alphabet = "0123456789";
  const generated = generateSecureRandomString(10, alphabet, (length) => {
    assert.ok(length >= 16);
    return Uint8Array.from([255, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  assert.equal(generated, "0123456789");
  assert.match(generated, /^[0-9]{10}$/);
});

test("secure random string generation validates its bounds and provider", () => {
  assert.throws(() => generateSecureRandomString(0, "abc", () => new Uint8Array([1])));
  assert.throws(() => generateSecureRandomString(8, "a", () => new Uint8Array([1])));
  assert.throws(() => generateSecureRandomString(8, "abc", () => new Uint8Array()));
});

test("shared password generation includes every selected character class", () => {
  let cursor = 0;
  const provider = (length) => {
    const bytes = new Uint8Array(length);
    for (let index = 0; index < length; index++) bytes[index] = (cursor++ * 17) % 256;
    return bytes;
  };
  const generated = generateSecurePassword(
    20,
    ["abcdefghijk", "ABCDEFGH", "0123456789", "!@#$%"],
    provider,
  );
  assert.equal(generated.length, 20);
  assert.match(generated, /[a-z]/);
  assert.match(generated, /[A-Z]/);
  assert.match(generated, /[0-9]/);
  assert.match(generated, /[!@#$%]/);
  assert.throws(() => generateSecurePassword(8, [], provider));
});

test("text analysis handles empty input, Unicode words and paragraph structure", () => {
  const empty = analyzeText("  \n  ");
  assert.equal(empty.words, 0);
  assert.equal(empty.sentences, 0);
  assert.equal(empty.paragraphs, 0);

  const result = analyzeText("Café 東京 123 👋 مرحبا world!");
  assert.equal(result.words, 5);
  assert.equal(result.sentences, 1);
  assert.equal(result.paragraphs, 1);
  assert.equal(analyzeText("First line.\n\nSecond line.").paragraphs, 2);
  assert.ok(result.charactersWithoutWhitespace < result.characters);
  assert.equal(analyzeText("👩‍💻").characters, 1);
});

test("text analysis calculates reading estimates and keyword frequency", () => {
  const text = Array.from({ length: 200 }, (_, index) => index % 2 === 0 ? "signal" : "workflow").join(" ");
  const result = analyzeText(text);
  assert.equal(result.words, 200);
  assert.equal(result.readingTimeSeconds, 60);
  assert.equal(result.speakingTimeSeconds, 93);
  assert.equal(result.topKeywords[0].count, 100);
});
