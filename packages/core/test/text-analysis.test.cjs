const test = require("node:test");
const assert = require("node:assert/strict");
const { analyzeText } = require("../../../.pw-core-tests/core/src/index.js");

test("empty input returns a zeroed analysis", () => {
  const result = analyzeText("  \n\t ");
  assert.equal(result.words, 0);
  assert.equal(result.characters, 0);
  assert.equal(result.sentences, 0);
  assert.deepEqual(result.topKeywords, []);
});

test("counts words, sentences and paragraphs consistently", () => {
  const result = analyzeText("Hello world! This is a test.\n\nSecond paragraph.");
  assert.equal(result.words, 8);
  assert.equal(result.sentences, 3);
  assert.equal(result.paragraphs, 2);
  assert.equal(result.longestSentenceWords, 4);
  assert.equal(result.readingTimeSeconds, 3);
});

test("counts Unicode graphemes separately from letters and whitespace", () => {
  const result = analyzeText("café 👩‍🔬");
  assert.equal(result.words, 1);
  assert.equal(result.characters, 6);
  assert.equal(result.charactersWithoutWhitespace, 5);
  assert.equal(result.letters, 4);
});

test("keyword extraction ignores common words and sorts deterministically", () => {
  const result = analyzeText("Tools help people. Tools help teams. People build tools.");
  assert.deepEqual(result.topKeywords.slice(0, 2), [
    { word: "tools", count: 3 },
    { word: "help", count: 2 },
  ]);
});

test("reading and speaking estimates are zero for empty content and positive for text", () => {
  const empty = analyzeText("");
  const populated = analyzeText("One two three four five six seven eight nine ten.");
  assert.equal(empty.readingTimeSeconds, 0);
  assert.equal(empty.speakingTimeSeconds, 0);
  assert.ok(populated.readingTimeSeconds > 0);
  assert.ok(populated.speakingTimeSeconds > 0);
});
