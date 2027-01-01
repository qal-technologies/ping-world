const test = require("node:test");
const assert = require("node:assert/strict");
const dates = require("../../../.pw-core-tests/core/src/dateUtils.js");
const duration = require("../../../.pw-core-tests/core/src/duration.js");
const math = require("../../../.pw-core-tests/core/src/mathUtils.js");
const text = require("../../../.pw-core-tests/core/src/textUtils.js");
const segments = require("../../../.pw-core-tests/core/src/textSegmentation.js");
const preferences = require("../../../.pw-core-tests/core/src/preferences.js");
const config = require("../../../.pw-core-tests/config/src/index.js");
const password = require("../../../.pw-core-tests/core/src/password.js");
const piping = require("../../../.pw-core-tests/core/src/quizPiping.js");
const quizShare = require("../../../.pw-core-tests/core/src/quizShareUrl.js");

test("date helpers reject invalid values and use calendar-day arithmetic", () => {
  assert.equal(dates.toValidDate("not-a-date"), null);
  assert.equal(dates.differenceInCalendarDays("2026-12-24T23:00:00Z", "2026-12-25T01:00:00Z"), 1);
  assert.equal(dates.isSameCalendarDay("2026-12-25T01:00:00Z", "2026-12-25T23:00:00Z"), true);
  assert.equal(dates.toISOStringOrNull("invalid"), null);
});

test("duration formatting uses readable threshold-based units", () => {
  assert.equal(duration.formatDuration(8), "8 sec");
  assert.equal(duration.formatDuration(75), "1 min 15 sec");
  assert.equal(duration.formatDuration(3900), "1 hr 5 min");
  assert.equal(duration.formatDuration(93600), "1 day 2 hr");
  assert.equal(duration.formatDuration(-75), "−1 min 15 sec");
  assert.equal(duration.formatDuration(0), "0 sec");
  assert.equal(duration.formatDuration(0.2), "<1 sec");
  assert.equal(duration.formatDuration(Number.NaN), "");
  assert.equal(duration.formatDuration(3600, { style: "long" }), "1 hour");
  assert.equal(duration.formatDuration(90061, { style: "long", maxUnits: 3 }), "1 day 1 hour 1 minute");
});

test("math helpers handle statistics and invalid boundaries", () => {
  assert.equal(math.clamp(12, 0, 10), 10);
  assert.equal(math.roundTo(1.005, 2), 1.01);
  assert.equal(math.percentageChange(0, 10), null);
  assert.equal(math.greatestCommonDivisor(54, 24), 6);
  assert.equal(math.leastCommonMultiple(4, 6), 12);
  assert.equal(math.evaluateArithmeticExpression("12 + 3 * (4 - 2)"), 18);
  assert.equal(math.evaluateArithmeticExpression("-2.5 * -4 + .5"), 10.5);
  assert.equal(math.evaluateArithmeticExpression("round(score / total * 100, 1)", { score: 17, total: 20 }), 85);
  assert.throws(() => math.evaluateArithmeticExpression("1 / 0"), /divide by zero/i);
  assert.throws(() => math.evaluateArithmeticExpression("1 + globalThis.process"), /expected|unsupported|valid arithmetic/i);
  assert.throws(() => math.evaluateArithmeticExpression("2 ** 3"), /expected|unsupported|valid arithmetic/i);
  assert.deepEqual(math.summarizeNumbers([1, 2, 3, 4]), {
    count: 4, sum: 10, mean: 2.5, median: 2.5, minimum: 1, maximum: 4,
    range: 3, populationStandardDeviation: Math.sqrt(1.25),
  });
});

test("password entropy estimates use the selected sets and reject invalid ranges", () => {
  assert.equal(password.estimateSecurePasswordEntropy(8, ["ab", "12"]), 14);
  assert.ok(password.estimateSecurePasswordEntropy(16, ["ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz", "0123456789"]) > 80);
  assert.throws(() => password.estimateSecurePasswordEntropy(1, ["ab", "12"]), /too short/i);
  assert.throws(() => password.estimateSecurePasswordEntropy(8, []), /at least one/i);
});

test("text helpers preserve unicode and enforce chunk bounds", () => {
  assert.equal(text.normalizeTextWhitespace("  hello   world\r\n  next  "), "hello world\nnext");
  assert.equal(text.slugifyText("  Crème brûlée / 東京  "), "crème-brûlée-東京");
  assert.deepEqual(text.splitTextIntoChunks("one two three four", 8), ["one two", "three", "four"]);
  assert.equal(text.countOccurrences("Aa aa", "aa", false), 2);
  assert.equal(text.truncateText("A😀BC", 2), "A…");
  assert.deepEqual(text.splitTextIntoChunks("A😀BC", 2), ["A😀", "BC"]);
});

const images = require("../../../.pw-core-tests/core/src/imageProcessing.js");
const qr = require("../../../.pw-core-tests/core/src/qrPayload.js");
const mediaRouting = require("../../../.pw-core-tests/core/src/mediaFileRouting.js");
const quizEvaluation = require("../../../.pw-core-tests/core/src/quizEvaluation.js");
const quizAttempts = require("../../../.pw-core-tests/core/src/quizAttempts.js");
const quizValidation = require("../../../.pw-core-tests/core/src/quizValidation.js");
const anonymousMessages = require("../../../.pw-core-tests/core/src/anonymousMessages.js");
const quizResponseMedia = require("../../../.pw-core-tests/core/src/quizResponseMedia.js");
const quizPiping = require("../../../.pw-core-tests/core/src/quizPiping.js");
const quizRouting = require("../../../.pw-core-tests/core/src/quizRouting.js");
const anonymousFilters = require("../../../.pw-core-tests/core/src/anonymousMessageFilters.js");
const quizAnalytics = require("../../../.pw-core-tests/core/src/quizAnalytics.js");

test("image planning preserves aspect ratio and processing releases decoded resources", async () => {
  assert.deepEqual(images.fitImageDimensions(4000, 2000, 1000, 1000), { width: 1000, height: 500 });
  let disposed = false;
  const result = await images.processImage("source", {
    async decode() { return { image: { id: 1 }, width: 4000, height: 2000, dispose() { disposed = true; } }; },
    async encode(_image, options) { return options; },
  }, { maxWidth: 1000 });
  assert.equal(result.width, 1000);
  assert.equal(result.height, 500);
  assert.equal(disposed, true);

  const detailed = await images.processImageWithMetadata("source", {
    async decode() { return { image: {}, width: 300, height: 150 }; },
    async encode(_image, options) { return options; },
  }, { maxWidth: 100 });
  assert.equal(detailed.sourceWidth, 300);
  assert.equal(detailed.sourceHeight, 150);
  assert.equal(detailed.width, 100);
  assert.equal(detailed.height, 50);
});

test("QR payload builder formats common payloads and validates inputs", () => {
  assert.equal(qr.createQrPayload({ type: "url", value: "https://example.com" }), "https://example.com/");
  assert.match(qr.createQrPayload({ type: "wifi", ssid: "Office;Guest", password: "a;b" }), /S:Office\\;Guest;/);
  assert.match(qr.createQrPayload({ type: "contact", name: "Ada Lovelace", email: "ada@example.com" }), /BEGIN:VCARD/);
  const contact = qr.createQrPayload({
    type: "contact",
    name: "Ada, Lovelace;Engineer\nResearcher",
    organization: "Analytical, Engines;Ltd",
    website: "https://example.com",
  });
  assert.match(contact, /FN:Ada\\, Lovelace\\;Engineer\\nResearcher/);
  assert.match(contact, /ORG:Analytical\\, Engines\\;Ltd/);
  assert.throws(() => qr.createQrPayload({ type: "contact", name: "Ada", email: "not-an-email" }), TypeError);
  assert.throws(() => qr.createQrPayload({ type: "contact", name: "Ada", website: "javascript:alert(1)" }), TypeError);
  assert.throws(() => qr.createQrPayload({ type: "phone", number: "123:payload" }), TypeError);
  assert.doesNotMatch(qr.createQrPayload({ type: "wifi", ssid: "Guest", password: "ignored", security: "nopass" }), /P:/);
  assert.throws(() => qr.createQrPayload({ type: "url", value: "javascript:alert(1)" }), TypeError);
});

test("text segmentation helpers are independently reusable", () => {
  assert.deepEqual(segments.segmentWords("Hello, world! don't stop."), ["Hello", "world", "don't", "stop"]);
  assert.deepEqual(segments.segmentSentences("First sentence. Second sentence!"), ["First sentence.", "Second sentence!"]);
  assert.deepEqual(segments.segmentLines("one\r\ntwo\n"), ["one", "two", ""]);
  assert.deepEqual(segments.segmentLines("one\n\ntwo", { includeEmpty: false }), ["one", "two"]);
  assert.deepEqual(segments.segmentParagraphs("one\n\ntwo\n\nthree"), ["one", "two", "three"]);
  assert.equal(segments.countWords("one two three"), 3);
  assert.equal(segments.countWords("one two", "not_a_valid_locale_tag!"), 2);
  assert.equal(segments.countSentences("One. Two."), 2);
  assert.equal(segments.countParagraphs("One\n\nTwo"), 2);
  assert.equal(segments.countLines("One\nTwo"), 2);
  assert.deepEqual(segments.segmentCharacters("A😀e\u0301"), ["A", "😀", "e\u0301"]);
});

test("grapheme fallback preserves combining marks, joined emoji and flags", () => {
  const originalSegmenter = Intl.Segmenter;
  Object.defineProperty(Intl, "Segmenter", { configurable: true, value: undefined });
  const combiningCharacter = String.fromCharCode(0x0301);
  try {
    assert.deepEqual(
      segments.segmentCharacters("A😀e" + combiningCharacter + "👩🏽‍💻🇳🇬"),
      ["A", "😀", "e" + combiningCharacter, "👩🏽‍💻", "🇳🇬"],
    );
  } finally {
    Object.defineProperty(Intl, "Segmenter", { configurable: true, writable: true, value: originalSegmenter });
  }
});

test("media routing classifies only supported image, audio and video inputs", () => {
  assert.equal(mediaRouting.classifyMediaFile({ name: "photo.webp", type: "image/webp" }), "image");
  assert.equal(mediaRouting.classifyMediaFile({ name: "track.mp3", type: "application/octet-stream" }), "audio");
  assert.equal(mediaRouting.classifyMediaFile({ name: "clip.mov", type: "" }), "video");
  assert.equal(mediaRouting.classifyMediaFile({ name: "notes.pdf", type: "application/pdf" }), "unsupported");
  assert.equal(mediaRouting.classifyMediaFile({ name: "fake.mp4", type: "application/pdf" }), "unsupported");
});

test("quiz attempt action parsing preserves legacy saves and rejects unknown actions", () => {
  assert.equal(quizAttempts.parseQuizAttemptAction(undefined), "save");
  assert.equal(quizAttempts.parseQuizAttemptAction("start"), "start");
  assert.equal(quizAttempts.parseQuizAttemptAction("save"), "save");
  assert.equal(quizAttempts.parseQuizAttemptAction("quit"), "quit");
  assert.equal(quizAttempts.parseQuizAttemptAction("delete"), null);
  assert.equal(quizAttempts.parseQuizAttemptAction(null), null);
});

test("shared quiz grading normalizes legacy option indexes and stable IDs", () => {
  const question = {
    type: "multiple_choice",
    options: [{ id: "red", text: "Red" }, { id: "blue", text: "Blue" }],
  };
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, 1, "blue"), true);
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, "blue", 1), true);
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, "red", "blue"), false);
});

test("shared quiz grading compares checkbox sets independent of order", () => {
  const question = {
    type: "checkbox",
    options: [{ id: "a" }, { id: "b" }, { id: "c" }],
  };
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, ["b", "a"], ["a", "b"]), true);
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, [0, 2], ["a", "b"]), false);
});

test("shared quiz grading resolves piped input text and handles unanswered keys", () => {
  const question = { type: "input", caseSensitive: false, options: [] };
  assert.equal(
    quizEvaluation.evaluateQuizAnswer(question, "PORT HARCOURT", "@city", (value) => value.replace("@city", "Port Harcourt")),
    true,
  );
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, "", "answer"), false);
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, "free response", null), undefined);
  assert.equal(quizEvaluation.evaluateQuizAnswer(question, undefined, null), undefined);
});

test("quiz draft validation catches incomplete questions and invalid routes", () => {
  const invalid = quizValidation.validateQuizDraft({
    title: "Assessment",
    type: "quiz",
    questions: [{
      id: "q1",
      type: "multiple_choice",
      text: "",
      options: [{ id: "a", text: "A" }],
      correctIndex: "missing",
      skipTo: "deleted-question",
    }],
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.issues.some((issue) => issue.code === "missing-question-text"));
  assert.ok(invalid.issues.some((issue) => issue.code === "insufficient-options"));
  assert.ok(invalid.issues.some((issue) => issue.code === "invalid-answer-key"));
  assert.ok(invalid.issues.some((issue) => issue.code === "unknown-branch-target"));
});

test("quiz draft validation rejects categories that differ only by letter casing", () => {
  const result = quizValidation.validateQuizDraft({
    title: "Ambiguous groups",
    type: "quiz",
    questions: [
      { id: "q1", type: "input", text: "First", category: "Science", options: [] },
      { id: "q2", type: "input", text: "Second", category: "science", options: [] },
      { id: "q3", type: "input", text: "Third", category: "Science", options: [] },
    ],
  });
  assert.equal(result.valid, false);
  assert.equal(
    result.issues.filter((issue) => issue.code === "ambiguous-category-casing").length,
    1,
  );
});

test("quiz draft validation accepts supported end and category routes", () => {
  const valid = quizValidation.validateQuizDraft({
    title: "Branching assessment",
    type: "quiz",
    questions: [
      { id: "q1", type: "multiple_choice", text: "Choose", category: "Start", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correctIndex: "a", skipTo: "end", skipToCat: "Details" },
      { id: "q2", type: "input", text: "Explain", category: "Details", options: [], correctIndex: "" },
    ],
  });
  assert.equal(valid.valid, true);
});

test("weighted checkbox scoring is bounded and penalizes wrong selections", () => {
  const question = {
    type: "checkbox",
    options: [
      { id: "a", scoreWeight: 2 },
      { id: "b", scoreWeight: 1 },
      { id: "c", scoreWeight: 1 },
    ],
  };
  assert.deepEqual(
    quizEvaluation.calculateWeightedCheckboxScore(question, ["a", "b"], ["a", "b"]),
    { earned: 3, possible: 3 },
  );
  assert.deepEqual(
    quizEvaluation.calculateWeightedCheckboxScore(question, ["a", "b", "c"], ["a", "b"]),
    { earned: 2, possible: 3 },
  );
  assert.deepEqual(
    quizEvaluation.calculateWeightedCheckboxScore(question, ["a", "a", "b"], ["a", "b"]),
    { earned: 3, possible: 3 },
  );
});

test("quiz answer deduplication keeps the latest answer and filters unknown IDs", () => {
  const answers = [
    { questionId: "q1", answer: "first" },
    { questionId: "unknown", answer: "ignored" },
    { questionId: "q1", answer: "latest" },
    { questionId: "q2", answer: "second" },
  ];
  assert.deepEqual(
    quizEvaluation.dedupeQuizAnswers(answers, new Set(["q1", "q2"])),
    [
      { questionId: "q1", answer: "latest" },
      { questionId: "q2", answer: "second" },
    ],
  );
});

test("business card QR payloads resolve to real URLs, email links or vCards", () => {
  assert.equal(
    qr.createBusinessCardQrPayload({ website: "example.com", email: "hello@example.com" }),
    "https://example.com/",
  );
  assert.equal(
    qr.createBusinessCardQrPayload({ email: "hello@example.com" }),
    "mailto:hello@example.com",
  );
  const contact = qr.createBusinessCardQrPayload({
    website: "javascript:alert(1)",
    email: "invalid",
    name: "Ada Lovelace",
    company: "Analytical Engines",
    phone: "+441234567890",
  });
  assert.match(contact, /^BEGIN:VCARD\r\n/);
  assert.match(contact, /FN:Ada Lovelace/);
  assert.match(contact, /TEL:\+441234567890/);
});

test("quiz validation rejects cyclic direct branching routes", () => {
  const options = [
    { id: "yes", text: "Yes" },
    { id: "no", text: "No" },
  ];
  const result = quizValidation.validateQuizDraft({
    title: "Branch cycle",
    type: "survey",
    questions: [
      { id: "q1", type: "multiple_choice", text: "First?", options, skipTo: "q2" },
      { id: "q2", type: "multiple_choice", text: "Second?", options, skipTo: "q1" },
    ],
  });
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "branch-cycle"));
});

test("quiz validation requires true-false options and a logic true destination", () => {
  const trueFalse = quizValidation.validateQuizDraft({
    title: "Incomplete",
    type: "survey",
    questions: [{ id: "q1", type: "true_false", text: "Ready?", options: [{ id: "yes", text: "Yes" }] }],
  });
  assert.ok(trueFalse.issues.some((issue) => issue.code === "insufficient-options"));

  const logic = quizValidation.validateQuizDraft({
    title: "Logic",
    type: "survey",
    questions: [{ id: "q1", type: "logic", logicExpression: "answer === true" }],
  });
  assert.ok(logic.issues.some((issue) => issue.code === "missing-logic-route"));
});

test("shared quiz branching detection covers logic, input and option fallback routes", () => {
  assert.equal(quizValidation.quizHasBranching([
    { id: "logic", type: "logic", logicTrueRoute: "q2" },
  ]), true);
  assert.equal(quizValidation.quizHasBranching([
    { id: "input", type: "input", inputBranchRules: [{ keyword: "yes" }] },
  ]), true);
  assert.equal(quizValidation.quizHasBranching([
    { id: "choice", type: "multiple_choice", options: [{ id: "a", elseSkipTo: "q2" }] },
  ]), true);
  assert.equal(quizValidation.quizHasBranching([
    { id: "plain", type: "multiple_choice", options: [{ id: "a" }, { id: "b" }] },
  ]), false);
});

test("preferences normalize Pro appearance, navigation and effects safely", () => {
  const defaults = preferences.normalizePreferences({});
  assert.equal(defaults.appearance.proStyle, "classic");
  assert.equal(defaults.appearance.navigationStyle, "standard");
  assert.equal(defaults.appearance.effectStyle, "none");
  assert.equal(defaults.appearance.backgroundImageDataUrl, null);

  const selected = preferences.normalizePreferences({
    appearance: {
      proStyle: "cyan",
      navigationStyle: "bottom",
      effectStyle: "glitter",
      backgroundImageDataUrl: "data:image/webp;base64,AAAA",
    },
  });
  assert.equal(selected.appearance.proStyle, "blue");
  assert.equal(selected.appearance.navigationStyle, "bottom");
  assert.equal(selected.appearance.effectStyle, "glitter");
  assert.equal(selected.appearance.backgroundImageDataUrl, "data:image/webp;base64,AAAA");

  const invalid = preferences.normalizePreferences({
    appearance: {
      proStyle: "javascript:alert(1)",
      navigationStyle: "fixed-overlay",
      effectStyle: "url(javascript:alert(1))",
      backgroundImageDataUrl: "data:image/svg+xml,<svg onload=alert(1)>",
    },
  });
  assert.equal(invalid.appearance.proStyle, "classic");
  assert.equal(invalid.appearance.navigationStyle, "standard");
  assert.equal(invalid.appearance.effectStyle, "none");
  assert.equal(invalid.appearance.backgroundImageDataUrl, null);

  const legacy = preferences.normalizePreferences({
    appearance: { proStyle: "amber" },
  });
  assert.equal(legacy.appearance.proStyle, "orange");
  const compactLegacy = preferences.normalizePreferences({
    appearance: { proStyle: "compact" },
  });
  assert.equal(compactLegacy.appearance.proStyle, "classic");
  assert.equal(compactLegacy.appearance.density, "compact");
});

test("shared quiz scoring ignores keyless essays and untrusted client correctness flags", () => {
  const questions = [
    { id: "essay", type: "input", options: [] },
    { id: "choice", type: "multiple_choice", options: [{ id: "right" }, { id: "wrong" }] },
    {
      id: "weighted",
      type: "checkbox",
      options: [
        { id: "a", scoreWeight: 2 },
        { id: "b", scoreWeight: 1 },
        { id: "c", scoreWeight: 1 },
      ],
    },
  ];
  const answers = [
    { questionId: "essay", answer: "An essay response", correct: true },
    { questionId: "choice", answer: "wrong", correct: true },
    { questionId: "weighted", answer: ["a", "b", "c"], correct: true },
  ];
  const score = quizEvaluation.calculateQuizScore(
    questions,
    answers,
    { essay: null, choice: "right", weighted: ["a", "b"] },
    ["essay", "choice", "weighted", "weighted"],
  );
  assert.deepEqual(score, { earned: 2, possible: 4 });
});

test("shared quiz scoring resolves piped answers and credits uploaded files by completion", () => {
  const questions = [
    { id: "city", type: "input", options: [], caseSensitive: false },
    { id: "upload", type: "upload", options: [] },
  ];
  const score = quizEvaluation.calculateQuizScore(
    questions,
    [
      { questionId: "city", answer: "PORT HARCOURT" },
      { questionId: "upload", fileUrl: "https://files.example.test/answer.pdf" },
    ],
    { city: "@city" },
    ["city", "upload"],
    { resolveExpectedText: (value) => value.replace("@city", "Port Harcourt") },
  );
  assert.deepEqual(score, { earned: 2, possible: 2 });
});

test("shared quiz scoring never credits a skipped answer even if it retains an earlier correct value", () => {
  const questions = [
    { id: "choice", type: "multiple_choice", options: [{ id: "yes" }, { id: "no" }] },
    { id: "upload", type: "upload", options: [] },
  ];
  const score = quizEvaluation.calculateQuizScore(
    questions,
    [
      { questionId: "choice", answer: "yes", passed: true },
      { questionId: "upload", fileUrl: "quiz-1/attempt-1/upload.pdf", passed: true },
    ],
    { choice: "yes" },
    ["choice", "upload"],
  );
  assert.deepEqual(score, { earned: 0, possible: 2 });
});

test("shared quiz scoring includes unanswered reached questions but excludes keyless essays", () => {
  const questions = [
    { id: "choice", type: "multiple_choice", options: [{ id: "yes" }, { id: "no" }] },
    { id: "essay", type: "input", options: [] },
    { id: "weighted", type: "checkbox", options: [{ id: "a", scoreWeight: 2 }, { id: "b", scoreWeight: 1 }] },
  ];
  const score = quizEvaluation.calculateQuizScore(
    questions,
    [{ questionId: "weighted", answer: ["a"] }],
    { choice: "yes", essay: null, weighted: ["a", "b"] },
    ["choice", "essay", "weighted"],
  );
  assert.deepEqual(score, { earned: 2, possible: 4 });
});

test("shared quiz scoring suppresses scores for surveys and deduplicates revisited answers", () => {
  const questions = [
    { id: "q1", type: "multiple_choice", options: [{ id: "yes" }, { id: "no" }] },
  ];
  const answers = [
    { questionId: "q1", answer: "yes" },
    { questionId: "q1", answer: "no" },
  ];
  assert.deepEqual(
    quizEvaluation.calculateQuizScore(questions, answers, { q1: "yes" }, ["q1"]),
    { earned: 0, possible: 1 },
  );
  assert.deepEqual(
    quizEvaluation.calculateQuizScore(questions, answers, { q1: "yes" }, ["q1"], { isSurvey: true }),
    { earned: 0, possible: 0 },
  );
});

test("anonymous message payload validation normalizes content and sender tags", () => {
  const payload = anonymousMessages.normalizeAnonymousMessagePayload({
    recipientId: "550e8400-e29b-41d4-a716-446655440000",
    content: "  Hello\u0000 there  ",
    senderTag: "  Reply\u0000\nTag  ",
  });
  assert.equal(payload.content, "Hello there");
  assert.equal(payload.senderTag, "ReplyTag");
});

test("anonymous message payload validation rejects malformed recipients and message lengths", () => {
  assert.throws(
    () => anonymousMessages.normalizeAnonymousMessagePayload({
      recipientId: "not-a-uuid",
      content: "Hello",
    }),
    /inbox could not be found/i,
  );
  assert.throws(
    () => anonymousMessages.normalizeAnonymousMessagePayload({
      recipientId: "550e8400-e29b-41d4-a716-446655440000",
      content: "no",
    }),
    /3 to 1,000 characters/i,
  );
});

test("quiz response media paths must match quiz, attempt and question scope", () => {
  const valid = "quiz-1/attempt-2/question_1-abc123.webp";
  assert.equal(quizResponseMedia.isQuizResponseMediaPath(valid, "quiz-1", "attempt-2", "question_1"), true);
  assert.equal(quizResponseMedia.isQuizResponseMediaPath(valid, "other-quiz", "attempt-2", "question_1"), false);
  assert.equal(quizResponseMedia.isQuizResponseMediaPath(valid, "quiz-1", "other-attempt", "question_1"), false);
  assert.equal(quizResponseMedia.isQuizResponseMediaPath(valid, "quiz-1", "attempt-2", "question-2"), false);
  assert.equal(quizResponseMedia.isQuizResponseMediaPath("../attempt-2/question_1-a.webp", "quiz-1", "attempt-2", "question_1"), false);
});

test("quiz draft validation detects loops through normal progression and category routes", () => {
  const progressionLoop = quizValidation.validateQuizDraft({
    title: "Looping assessment",
    type: "quiz",
    questions: [
      { id: "q1", type: "input", text: "First", options: [] },
      { id: "q2", type: "input", text: "Second", options: [], skipTo: "q1" },
    ],
  });
  assert.ok(progressionLoop.issues.some((issue) => issue.code === "branch-cycle"));

  const categoryLoop = quizValidation.validateQuizDraft({
    title: "Category loop",
    type: "quiz",
    questions: [
      { id: "q1", type: "input", text: "First", category: "Start", options: [], skipToCat: "Start" },
      { id: "q2", type: "input", text: "Second", category: "Details", options: [] },
    ],
  });
  assert.ok(categoryLoop.issues.some((issue) => issue.code === "branch-cycle"));
});

test("quiz flow analysis reports reachable edges and unreachable questions", () => {
  const analysis = quizValidation.analyzeQuizFlow([
    { id: "q1", type: "input", text: "Start", options: [] },
    {
      id: "q2",
      type: "multiple_choice",
      text: "Route",
      options: [
        { id: "a", text: "Continue", skipTo: "q4" },
        { id: "b", text: "Other", skipTo: "q3" },
      ],
    },
    { id: "q3", type: "input", text: "Third", options: [] },
    { id: "q4", type: "input", text: "Fourth", options: [], skipTo: "end" },
    { id: "q5", type: "input", text: "Orphan", options: [], skipTo: "end" },
  ]);

  assert.equal(analysis.entryQuestionId, "q1");
  assert.equal(analysis.hasCycle, false);
  assert.deepEqual(analysis.unreachableQuestionIds, ["q5"]);
  assert.ok(analysis.edges.some((edge) => edge.from === "q2" && edge.to === "q4" && edge.kind === "branch"));
  assert.ok(analysis.edges.some((edge) => edge.from === "q1" && edge.to === "q2" && edge.kind === "next"));
});

test("quiz validation blocks questions that cannot be reached", () => {
  const validation = quizValidation.validateQuizDraft({
    title: "Unreachable question",
    type: "quiz",
    questions: [
      { id: "q1", type: "input", text: "First", options: [], skipTo: "end" },
      { id: "q2", type: "input", text: "Never reached", options: [] },
    ],
  });

  assert.ok(validation.issues.some((issue) => issue.code === "unreachable-questions"));
});

test("quiz draft validation accepts a forward category route without a loop", () => {
  const valid = quizValidation.validateQuizDraft({
    title: "Category route",
    type: "quiz",
    questions: [
      { id: "q1", type: "input", text: "First", category: "Start", options: [], skipToCat: "Details" },
      { id: "q2", type: "input", text: "Second", category: "Details", options: [] },
    ],
  });
  assert.equal(valid.valid, true);
});

test("shared quiz piping resolves participant details and arithmetic expressions", () => {
  const context = { userData: { name: "Ada Lovelace" }, score: 7 };
  assert.equal(quizPiping.resolvePipedText("Hello @name", context), "Hello Ada Lovelace");
  assert.equal(quizPiping.resolvePipedText("Total: @eval:{2 + 3 * 4}", context), "Total: 14");
  assert.equal(quizPiping.resolvePipedText("Value: @eval:{(2 + 3) * 4}", context), "Value: 20");
});

test("shared quiz conditions support text and numeric comparisons", () => {
  const context = { userData: { name: "Ada" }, score: 7 };
  assert.equal(quizPiping.evaluateQuizCondition("@name MATCH 'Ada'", context), true);
  assert.equal(quizPiping.evaluateQuizCondition("@name MATCH 'ada'", context), false);
  assert.equal(quizPiping.evaluateQuizCondition("@name match 'ada'", context), true);
  assert.equal(quizPiping.evaluateQuizCondition("@score >= 5", context), true);
  assert.equal(quizPiping.evaluateQuizCondition("@score < 5", context), false);
});

test("quiz answer normalization rejects NaN and duplicate checkbox selections", () => {
  const checkbox = {
    id: "q-checkbox",
    type: "checkbox",
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
    ],
  };

  assert.equal(quizEvaluation.hasQuizAnswerValue(Number.NaN), false);
  assert.equal(quizEvaluation.hasQuizAnswerValue(Number.POSITIVE_INFINITY), false);
  assert.equal(quizEvaluation.hasQuizAnswerValue(0), true);
  assert.equal(
    quizEvaluation.evaluateQuizAnswer(checkbox, ["a", "a", "b"], ["b", "a"]),
    true,
  );
});

test("unkeyed written quiz responses remain ungraded", () => {
  const question = {
    id: "essay-1",
    type: "input",
    text: "Explain your answer",
    options: [],
    correctIndex: null,
  };
  assert.equal(
    quizEvaluation.evaluateQuizAnswer(question, "A detailed response", null),
    undefined,
  );
  assert.deepEqual(
    quizEvaluation.calculateQuizScore(
      [question],
      [{ questionId: "essay-1", answer: "A detailed response" }],
      {},
      ["essay-1"],
    ),
    { earned: 0, possible: 0 },
  );
});

test("quiz upload scoring requires a file reference, not a filename", () => {
  const question = { id: "upload-1", type: "upload", options: [] };
  assert.equal(
    quizEvaluation.evaluateQuizAnswer(question, { answer: "fake-file-name.pdf" }, null),
    undefined,
  );
  assert.equal(
    quizEvaluation.evaluateQuizAnswer(question, { fileUrl: "quiz-1/attempt-1/upload-1-a.pdf" }, null),
    true,
  );
  assert.deepEqual(
    quizEvaluation.calculateQuizScore(
      [question],
      [{ questionId: "upload-1", answer: "fake-file-name.pdf" }],
      {},
      ["upload-1"],
    ),
    { earned: 0, possible: 1 },
  );
  assert.deepEqual(
    quizEvaluation.calculateQuizScore(
      [question],
      [{ questionId: "upload-1", fileUrl: "quiz-1/attempt-1/upload-1-a.pdf" }],
      {},
      ["upload-1"],
    ),
    { earned: 1, possible: 1 },
  );
});

test("business card QR prefers a real website or mailto destination", () => {
  assert.equal(
    qr.createBusinessCardQrPayload({
      name: "Ada Lovelace",
      website: "www.example.com",
      email: "ada@example.com",
    }),
    "https://www.example.com/",
  );
  assert.equal(
    qr.createBusinessCardQrPayload({
      name: "Ada Lovelace",
      website: "https://invalid-host",
      email: "ada@example.com",
    }),
    "mailto:ada@example.com",
  );
});

test("quiz draft validation rejects unsupported question types and empty branch keywords", () => {
  const validation = require("../../../.pw-core-tests/core/src/quizValidation.js");
  const unsupported = validation.validateQuizDraft({
    title: "Assessment",
    type: "quiz",
    questions: [{ id: "q1", type: "unsupported", text: "Question", options: [] }],
  });
  assert.equal(unsupported.valid, false);
  assert.ok(unsupported.issues.some((issue) => issue.code === "unsupported-question-type"));

  const emptyBranch = validation.validateQuizDraft({
    title: "Assessment",
    type: "quiz",
    questions: [
      {
        id: "q1",
        type: "input",
        text: "Enter a value",
        options: [],
        inputBranchRules: [{ keyword: "  ", skipTo: "end" }],
      },
    ],
  });
  assert.equal(emptyBranch.valid, false);
  assert.ok(emptyBranch.issues.some((issue) => issue.code === "empty-input-branch-keyword"));
});

test("preference style defaults and validation derive from shared appearance config", () => {
  assert.equal(
    preferences.DEFAULT_PREFERENCES.appearance.proStyle,
    config.PRO_APPEARANCE.defaultStyle,
  );
  assert.equal(
    preferences.normalizePreferences({ appearance: { proStyle: "unknown-style" } }).appearance.proStyle,
    config.PRO_APPEARANCE.defaultStyle,
  );
});

test("quiz branch path reconciliation removes decisions made after a backward navigation point", () => {
  const result = quizRouting.reconcileQuizBranchPath(
    ["q1", "q2"],
    "q3",
    [
      { fromQuestionId: "q1", targetQuestionId: "q2", questionIds: ["q2", "q2a"], at: "2026-01-01T00:00:00.000Z" },
      { fromQuestionId: "q3", targetQuestionId: "old-branch", questionIds: ["old-branch", "old-follow-up"], at: "2026-01-01T00:01:00.000Z" },
    ],
  );
  assert.deepEqual(result.visitedQuestionIds, ["q1", "q2", "q3", "q2a"]);
  assert.deepEqual(result.branchHistory.map((entry) => entry.fromQuestionId), ["q1"]);
});

test("shared quiz routing resolves option, input and logic branches", () => {
  const questions = [
    {
      id: "start",
      type: "multiple_choice",
      category: "Start",
      options: [
        { id: "yes", text: "Yes", skipTo: "details" },
        { id: "no", text: "No", skipToCat: "Finish" },
      ],
    },
    { id: "details", type: "input", category: "Details", options: [] },
    { id: "finish", type: "input", category: "Finish", options: [] },
    {
      id: "branch",
      type: "input",
      category: "Start",
      options: [],
      inputBranchRules: [{ keyword: "Ada", caseSensitive: false, skipTo: "details" }],
      elseSkipTo: "finish",
    },
    {
      id: "logic",
      type: "logic",
      category: "Start",
      options: [],
      logicExpression: "@score >= 5",
      logicTrueRoute: "group:Details",
      logicFalseRoute: "end",
    },
  ];
  const context = {
    userData: { name: "Ada" },
    userAnswers: [],
    questions,
    score: 7,
    scorePossible: 10,
    totalQuestions: 2,
  };

  assert.deepEqual(
    quizRouting.resolveQuizBranch(questions[0], questions[0].options, "yes", "", context),
    { targetQuestionId: "details" },
  );
  assert.deepEqual(
    quizRouting.resolveQuizBranch(questions[0], questions[0].options, "no", "", context),
    { category: "Finish" },
  );
  assert.deepEqual(
    quizRouting.resolveQuizBranch(questions[3], [], null, "Ada Lovelace", context),
    { targetQuestionId: "details" },
  );
  assert.deepEqual(
    quizRouting.resolveQuizBranch(questions[3], [], null, "Grace", context),
    { targetQuestionId: "finish" },
  );
  assert.deepEqual(
    quizRouting.resolveQuizBranch(questions[4], [], null, "", context),
    { category: "Details" },
  );
});

test("shared quiz routing normalizes case-insensitive end targets", () => {
  const question = {
    id: "q1",
    type: "multiple_choice",
    options: [{ id: "stop", text: "Stop", skipTo: "END" }],
  };
  const context = { questions: [{ id: "q1", type: "multiple_choice" }] };
  assert.deepEqual(
    quizRouting.resolveQuizBranch(question, question.options, "stop", "", context),
    { targetQuestionId: "end" },
  );
});

test("shared quiz routing safely rejects missing branch targets", () => {
  const question = {
    id: "q1",
    type: "multiple_choice",
    options: [{ id: "go", text: "Go", skipTo: "missing-question" }],
  };
  const context = {
    questions: [{ id: "q1", type: "multiple_choice" }],
  };
  assert.deepEqual(
    quizRouting.resolveQuizBranch(question, question.options, "go", "", context),
    {},
  );
});

test("shared quiz routing tolerates legacy primitive options", () => {
  const question = {
    id: "legacy",
    type: "multiple_choice",
    options: ["Continue", "Finish"],
  };
  const context = {
    questions: [
      { id: "legacy", type: "multiple_choice" },
      { id: "next", type: "input" },
    ],
  };
  assert.deepEqual(
    quizRouting.resolveQuizBranch(question, question.options, "Continue", "", context),
    {},
  );
});

test("anonymous inbox word filters normalize and match whole words or phrases", () => {
  const filters = anonymousFilters.normalizeAnonymousMessageFilter([
    "  Spoiler  ",
    "spoiler",
    "bad phrase",
    "  ",
    123,
  ]);
  assert.deepEqual(filters, ["spoiler", "bad phrase"]);
  assert.equal(
    anonymousFilters.matchesAnonymousMessageFilter("This contains a SPOILER.", filters),
    true,
  );
  assert.equal(
    anonymousFilters.matchesAnonymousMessageFilter("This is notspoilered.", filters),
    false,
  );
  assert.equal(
    anonymousFilters.matchesAnonymousMessageFilter("Please avoid the bad phrase here.", filters),
    true,
  );
});

test("shared quiz analytics calculate pass rates, question insights and survey votes", () => {
  const analytics = quizAnalytics.calculateQuizAnalytics({
    type: "quiz",
    questions: [
      {
        id: "choice",
        text: "Pick one",
        type: "multiple_choice",
        options: [{ id: "a", text: "Alpha" }, { id: "b", text: "Beta" }],
      },
      { id: "feedback", text: "Tell us", type: "input", options: [] },
    ],
    responses: [
      {
        takerNumber: 2,
        userData: { name: "Ada" },
        score: 2,
        scorePossible: 2,
        submissionReason: "completion",
        country: "NG",
        continent: "Africa",
        categoryScores: { Core: { total: 2, correct: 2 } },
        answers: [
          { questionId: "choice", answer: "b", correct: true },
          { questionId: "feedback", answer: "Useful feedback", passed: false },
        ],
      },
      {
        takerNumber: 1,
        userData: { name: "Bo" },
        score: 0,
        scorePossible: 2,
        submissionReason: "timeout",
        country: "GB",
        continent: "Europe",
        categoryScores: { Core: { total: 2, correct: 0 } },
        answers: [
          { questionId: "choice", answer: 0, correct: false },
          { questionId: "feedback", answer: "", passed: false },
        ],
      },
    ],
    responsesTotalCount: 2,
    isProTier: true,
  });

  assert.equal(analytics.totalParticipants, 2);
  assert.equal(analytics.totalPass, 1);
  assert.equal(analytics.totalFail, 1);
  assert.equal(analytics.passPct, 50);
  assert.equal(analytics.timeouts, 1);
  assert.equal(analytics.completions, 1);
  assert.equal(analytics.bestTaker.name, "Ada");
  assert.equal(analytics.worstTaker.name, "Bo");
  assert.equal(analytics.categoryStats.Core.pass, 2);
  assert.equal(analytics.categoryStats.Core.fail, 2);
  assert.equal(analytics.questionStats.choice.incorrect, 1);
  assert.equal(analytics.topFailedQuestion.text, "Pick one");
  assert.equal(analytics.surveyStats.feedback.attempts, 2);
  assert.equal(analytics.surveyStats.feedback.votes["Useful feedback"], 1);
  assert.deepEqual(analytics.countriesCount, { NG: 1, GB: 1 });
});

test("shared quiz answer text resolves legacy option indexes and booleans", () => {
  const questions = [{
    id: "choice",
    type: "multiple_choice",
    options: [
      { id: "true", text: "Yes" },
      { id: "false", text: "No" },
    ],
  }];
  assert.equal(quizAnalytics.resolveQuizAnswerToText(questions, "choice", 0), "Yes");
  assert.equal(quizAnalytics.resolveQuizAnswerToText(questions, "choice", "false"), "No");
  assert.equal(quizAnalytics.resolveQuizAnswerToText(questions, "choice", "legacy"), "legacy");
});

test("quiz category routes are case-insensitive across validation and flow analysis", () => {
  const quizValidation = require("../../../.pw-core-tests/core/src/quizValidation.js");
  const questions = [
    { id: "q1", type: "multiple_choice", text: "Choose", category: "Introduction", options: [{ id: "yes", text: "Yes" }, { id: "no", text: "No" }], correctIndex: "yes", skipToCat: "DETAILS" },
    { id: "q2", type: "input", text: "Explain", category: "Details", options: [] },
  ];
  const validation = quizValidation.validateQuizDraft({
    title: "Category routing",
    type: "quiz",
    questions,
  });
  assert.equal(validation.issues.some((issue) => issue.code === "unknown-branch-category"), false);
  assert.equal(validation.issues.some((issue) => issue.code === "unreachable-questions"), false);
  const flow = quizValidation.analyzeQuizFlow(questions);
  assert.ok(flow.edges.some((edge) => edge.from === "q1" && edge.to === "q2"));
});

test("quiz end and group route keywords are case-insensitive", () => {
  const quizValidation = require("../../../.pw-core-tests/core/src/quizValidation.js");
  const endResult = quizValidation.validateQuizDraft({
    title: "End route",
    type: "quiz",
    questions: [
      { id: "q1", type: "multiple_choice", text: "Continue?", options: [{ id: "yes", text: "Yes" }, { id: "no", text: "No" }], correctIndex: "yes", skipTo: "END" },
    ],
  });
  assert.equal(endResult.issues.some((issue) => issue.code === "unknown-branch-target"), false);

  const groupResult = quizValidation.validateQuizDraft({
    title: "Group route",
    type: "quiz",
    questions: [
      { id: "q1", type: "multiple_choice", text: "Continue?", category: "Start", options: [{ id: "yes", text: "Yes" }, { id: "no", text: "No" }], correctIndex: "yes", skipTo: "GROUP:details" },
      { id: "q2", type: "input", text: "Details", category: "Details", options: [], skipTo: "END" },
    ],
  });
  assert.equal(groupResult.issues.some((issue) => issue.code === "unknown-branch-target"), false);
  assert.equal(groupResult.issues.some((issue) => issue.code === "unknown-branch-category"), false);
  assert.equal(groupResult.issues.some((issue) => issue.code === "unreachable-questions"), false);
});

test("quiz builder grouping and movement preserve unrelated question slots", () => {
  const engine = require("../../../.pw-core-tests/core/src/quizBuilder.js");
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose-1" },
    { id: "a2", category: "A" },
    { id: "b1", category: "B" },
    { id: "loose-2" },
  ];

  const groups = engine.groupQuizQuestions(questions);
  assert.deepEqual(groups.uncategorized.map((item) => item.question.id), ["loose-1", "loose-2"]);
  assert.deepEqual(groups.categories.map((group) => group.name), ["A", "B"]);
  assert.deepEqual(groups.categories[0].questions.map((item) => item.index), [0, 2]);

  const moved = engine.moveQuizQuestion(questions, 0, "down", "A");
  assert.deepEqual(moved.questions.map((question) => question.id), ["a2", "loose-1", "a1", "b1", "loose-2"]);
  assert.equal(moved.activeIndex, 2);

  const edge = engine.moveQuizQuestionToEdge(questions, 2, "top", "A");
  assert.deepEqual(edge.questions.map((question) => question.id), ["a2", "loose-1", "a1", "b1", "loose-2"]);

  const movedCategory = engine.moveQuizCategory(questions, "B", "up");
  assert.deepEqual(movedCategory.map((question) => question.id), ["b1", "loose-1", "a1", "a2", "loose-2"]);

  const disbanded = engine.disbandQuizCategory(questions, "A");
  assert.deepEqual(disbanded.map((question) => question.category), [undefined, undefined, undefined, "B", undefined]);
});

test("quiz builder category assignment inserts into existing group without losing order", () => {
  const engine = require("../../../.pw-core-tests/core/src/quizBuilder.js");
  const questions = [
    { id: "a1", category: "A" },
    { id: "loose" },
    { id: "b1", category: "B" },
  ];
  const assigned = engine.setQuizQuestionCategory(questions, "loose", "A");
  assert.deepEqual(assigned.questions.map((question) => question.id), ["a1", "loose", "b1"]);
  assert.equal(assigned.questions[1].category, "A");
  assert.equal(assigned.activeIndex, 1);

  const ungrouped = engine.setQuizQuestionCategory(assigned.questions, "loose");
  assert.equal(ungrouped.questions[1].category, undefined);
  assert.equal(ungrouped.activeIndex, null);
});

test("quiz evaluation tokens reuse the shared calculation engine", () => {
  const context = { userData: {}, userAnswers: [], questions: [] };
  assert.equal(piping.resolveEvalExpressions("@eval:{sqrt(81) + 2^3}", context), "17");
  assert.equal(piping.resolveEvalExpressions("@eval:{round(10 / 3, 2)}", context), "3.33");
  assert.equal(piping.resolveEvalExpressions("@eval:{1 / 0}", context), "1 / 0");
});

test("quiz share URL normalization rejects object coercion and extracts legacy slugs", () => {
  assert.equal(quizShare.normalizeQuizCustomUrl("my-assessment"), "my-assessment");
  assert.equal(quizShare.normalizeQuizCustomUrl({ slug: "my-assessment" }), "my-assessment");
  assert.equal(quizShare.normalizeQuizCustomUrl({ data: { custom_id: "legacy-id" } }), "legacy-id");
  assert.equal(quizShare.normalizeQuizCustomUrl({ value: 42 }), "42");
  assert.equal(quizShare.normalizeQuizCustomUrl("[object Object]"), undefined);
  assert.equal(quizShare.normalizeQuizCustomUrl({ id: "[object Object]" }), undefined);
  assert.equal(quizShare.normalizeQuizCustomUrl("../outside"), undefined);
});
