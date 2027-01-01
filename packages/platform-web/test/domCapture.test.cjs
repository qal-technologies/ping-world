const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveDomCaptureDimensions } = require("../../../.pw-platform-tests/platform-web/src/domCapture.js");

test("DOM capture dimensions enforce a device pixel budget", () => {
  assert.deepEqual(resolveDomCaptureDimensions(300, 200, 2, 250000), {
    width: 600,
    height: 400,
    pixels: 240000,
  });
});

test("DOM capture dimensions reject invalid scale and oversized output", () => {
  assert.throws(() => resolveDomCaptureDimensions(300, 200, 0, 1000000), /dimensions are invalid/i);
  assert.throws(() => resolveDomCaptureDimensions(300, 200, 8, 1000000), /too large/i);
  assert.throws(() => resolveDomCaptureDimensions(0, 200, 1, 1000000), /dimensions are invalid/i);
});
