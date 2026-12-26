const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseHexColor,
  applyColorKeyToPixels,
  getAlphaBounds,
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

test("alpha bounds find the smallest visible pixel rectangle", () => {
  const pixels = new Uint8ClampedArray(4 * 3 * 4);
  pixels[(1 * 4 + 1) * 4 + 3] = 255;
  pixels[(1 * 4 + 2) * 4 + 3] = 255;
  pixels[(2 * 4 + 2) * 4 + 3] = 128;
  assert.deepEqual(getAlphaBounds(pixels, 4, 3), {
    x: 1,
    y: 1,
    width: 2,
    height: 2,
  });
});

test("alpha bounds return null for fully transparent images", () => {
  assert.equal(getAlphaBounds(new Uint8ClampedArray(4 * 2 * 4), 4, 2), null);
});

test("color key feathering softens pixels near the tolerance edge", () => {
  const pixels = new Uint8ClampedArray([
    100, 0, 0, 255,
    110, 0, 0, 255,
    150, 0, 0, 255,
  ]);
  applyColorKeyToPixels(pixels, { r: 0, g: 0, b: 0 }, 100, 50);
  assert.equal(pixels[3], 0);
  assert.equal(pixels[7], 51);
  assert.equal(pixels[11], 255);
});
