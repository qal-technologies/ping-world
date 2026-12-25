const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseHexColor,
  applyColorKeyToPixels,
} = require("../../../.pw-platform-tests/platform-web/src/imageCanvasEngine.js");

test("image canvas engine parses short and full hex colors", () => {
  assert.deepEqual(parseHexColor("#fff"), { r: 255, g: 255, b: 255 });
  assert.deepEqual(parseHexColor("#00a17f"), { r: 0, g: 161, b: 127 });
  assert.throws(() => parseHexColor("not-a-color"), /hexadecimal/i);
});

test("color key removes only pixels within the configured RGB tolerance", () => {
  const pixels = new Uint8ClampedArray([
    255, 255, 255, 255,
    250, 250, 250, 255,
    0, 0, 0, 255,
  ]);
  applyColorKeyToPixels(pixels, { r: 255, g: 255, b: 255 }, 10);
  assert.equal(pixels[3], 0);
  assert.equal(pixels[7], 0);
  assert.equal(pixels[11], 255);
});

test("color key validates pixel buffers and tolerance", () => {
  assert.throws(
    () => applyColorKeyToPixels(new Uint8ClampedArray([1, 2, 3]), { r: 0, g: 0, b: 0 }, 1),
    /RGBA/i,
  );
  assert.throws(
    () => applyColorKeyToPixels(new Uint8ClampedArray(4), { r: 0, g: 0, b: 0 }, -1),
    /tolerance/i,
  );
});
