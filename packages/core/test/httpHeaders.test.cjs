const test = require("node:test");
const assert = require("node:assert/strict");
const { extractBearerToken } = require("../../../.pw-core-tests/core/src/httpHeaders.js");

test("extracts bearer tokens independent of scheme casing and surrounding whitespace", () => {
  assert.equal(extractBearerToken("Bearer abc123"), "abc123");
  assert.equal(extractBearerToken("bearer abc123"), "abc123");
  assert.equal(extractBearerToken("  BEARER\tabc123  "), "abc123");
});

test("rejects malformed authorization headers", () => {
  for (const value of [null, undefined, "", "Basic abc123", "Bearer", "Bearer token with spaces", "Bearer\\\\" ]) {
    assert.equal(extractBearerToken(value), null);
  }
});
