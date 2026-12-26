const test = require("node:test");
const assert = require("node:assert/strict");
const { optimizeImageForStorage } = require("../../../.pw-platform-tests/platform-web/src/imageOptimization.js");

test("storage optimizer preserves non-raster, animated and already-WebP assets", async () => {
  for (const type of ["application/pdf", "image/svg+xml", "image/gif", "image/apng", "image/avif", "image/webp"]) {
    const input = new Blob(["original"], { type });
    const output = await optimizeImageForStorage(input);
    assert.equal(output, input, `Expected ${type} to remain unchanged.`);
  }
});

test("storage optimizer validates bounds and respects cancellation", async () => {
  const input = new Blob(["image"], { type: "image/jpeg" });
  await assert.rejects(
    () => optimizeImageForStorage(input, { maxDimension: 0 }),
    RangeError,
  );
  await assert.rejects(
    () => optimizeImageForStorage(input, { quality: 1.1 }),
    RangeError,
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => optimizeImageForStorage(input, { signal: controller.signal }),
    (error) => error && error.name === "AbortError",
  );
});

const {
  resolveImageEditorExportDimensions,
} = require("../../../.pw-platform-tests/platform-web/src/imageEditorEngine.js");
const mediaLimits = require("../../../.pw-platform-tests/platform-web/src/mediaLimits.js");

test("image editor engine derives rotated dimensions and rejects unsafe canvases", () => {
  assert.deepEqual(
    resolveImageEditorExportDimensions(1200, 800, 90, 2_000_000),
    { width: 800, height: 1200, pixels: 960_000 },
  );
  assert.throws(
    () => resolveImageEditorExportDimensions(8192, 8192, 0, 16_000_000),
    RangeError,
  );
  assert.throws(
    () => resolveImageEditorExportDimensions(100, 100, 45),
    RangeError,
  );
});

test("browser media limits are centralized and conservative", () => {
  assert.equal(mediaLimits.MAX_IMAGE_UPLOAD_BYTES, 25 * 1024 * 1024);
  assert.equal(mediaLimits.MAX_AUDIO_UPLOAD_BYTES, 50 * 1024 * 1024);
  assert.equal(mediaLimits.MAX_VIDEO_UPLOAD_BYTES, 250 * 1024 * 1024);
  assert.equal(mediaLimits.MAX_AUDIO_DURATION_SECONDS, 300);
  assert.equal(mediaLimits.MAX_VIDEO_TRIM_DURATION_SECONDS, 600);
});
