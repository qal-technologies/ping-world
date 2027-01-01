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

const { applyAudioFades, normalizeAudioChannels } = require("../../../.pw-platform-tests/platform-web/src/audioEditing.js");
const {
  selectSupportedVideoMimeType,
  validateVideoTrimRange,
  validateVideoPlaybackRate,
  validateVideoOutputDuration,
} = require("../../../.pw-platform-tests/platform-web/src/videoEditing.js");

test("audio fades are non-mutating and preserve the selected channel shape", () => {
  const source = new Float32Array([1, 1, 1, 1, 1, 1, 1, 1]);
  const [faded] = applyAudioFades([source], 4, {
    fadeInSeconds: 0.5,
    fadeOutSeconds: 0.5,
  });
  assert.deepEqual(Array.from(faded), [0, 1, 1, 1, 1, 1, 1, 0]);
  assert.deepEqual(Array.from(source), [1, 1, 1, 1, 1, 1, 1, 1]);
  assert.throws(
    () => applyAudioFades([source], 4, { fadeInSeconds: 2, fadeOutSeconds: 2 }),
    RangeError,
  );
});

test("video trim validation enforces source duration and browser export window", () => {
  assert.doesNotThrow(() => validateVideoTrimRange({ startTime: 0, endTime: 600 }, 900));
  assert.throws(
    () => validateVideoTrimRange({ startTime: 0, endTime: 601 }, 900),
    RangeError,
  );
  assert.throws(
    () => validateVideoTrimRange({ startTime: 10, endTime: 20 }, 15),
    RangeError,
  );
});

test("video codec selection safely falls through unsupported candidates", () => {
  assert.equal(
    selectSupportedVideoMimeType((mime) => mime === "video/webm"),
    "video/webm",
  );
  assert.equal(selectSupportedVideoMimeType(() => false), null);
});

test("audio normalization returns normalized copies without mutating input", () => {
  const source = new Float32Array([0.1, -0.2, 0.5]);
  const [normalized] = normalizeAudioChannels([source], 0.9);
  assert.ok(Math.abs(normalized[2] - 0.9) < 1e-6);
  assert.ok(Math.abs(normalized[1] + 0.36) < 1e-6);
  assert.ok(Math.abs(source[0] - 0.1) < 1e-7);
  assert.ok(Math.abs(source[1] + 0.2) < 1e-7);
  assert.equal(source[2], 0.5);
  assert.notEqual(normalized, source);
  assert.throws(() => normalizeAudioChannels([source], 1.2), RangeError);
});

test("video playback speed validation rejects unsafe rates", () => {
  assert.doesNotThrow(() => validateVideoPlaybackRate(0.5));
  assert.doesNotThrow(() => validateVideoPlaybackRate(2));
  assert.throws(() => validateVideoPlaybackRate(0.25), RangeError);
  assert.throws(() => validateVideoPlaybackRate(2.5), RangeError);
});

test("video output duration accounts for playback speed", () => {
  assert.doesNotThrow(() => validateVideoOutputDuration(300, 0.5));
  assert.throws(() => validateVideoOutputDuration(600, 0.5), RangeError);
  assert.throws(() => validateVideoOutputDuration(100, 0), RangeError);
});

test("WebP background encoder rejects unsupported and empty images before browser decoding", async () => {
  const { encodeImageAsWebP } = require("../../../.pw-platform-tests/platform-web/src/imageOptimization.js");
  await assert.rejects(
    () => encodeImageAsWebP(new Blob(["<svg/>"], { type: "image/svg+xml" })),
    /PNG, JPEG or WebP/,
  );
  await assert.rejects(
    () => encodeImageAsWebP(new Blob([], { type: "image/png" })),
    /empty/,
  );
  await assert.rejects(
    () => encodeImageAsWebP(new Blob(["x"], { type: "image/png" }), { maxDimension: 5000 }),
    /between 1 and 4096/,
  );
});

test("image editor export transform scales preview pan and blur dimensions", () => {
  const { resolveImageEditorTransform } = require("../../../.pw-platform-tests/platform-web/src/imageEditorEngine.js");
  assert.deepEqual(
    resolveImageEditorTransform({
      width: 4000,
      height: 2000,
      previewWidth: 400,
      previewHeight: 200,
      zoom: 2,
      panX: 12,
      panY: -5,
    }),
    {
      scaleX: 10,
      scaleY: 10,
      translateX: 120,
      translateY: -50,
      zoom: 2,
      filterScale: 10,
    },
  );
  assert.throws(
    () => resolveImageEditorTransform({
      width: 4000,
      height: 2000,
      previewWidth: 400,
      previewHeight: 200,
      zoom: 9,
    }),
    RangeError,
  );
});

const { resolveDomCaptureScale } = require("../../../.pw-platform-tests/platform-web/src/domCapture.js");

test("DOM export scale is reduced to fit the pixel budget", () => {
  const scale = resolveDomCaptureScale(1200, 800, 6, 8_000_000);
  assert.ok(scale < 6);
  assert.ok(Math.ceil(1200 * scale) * Math.ceil(800 * scale) <= 8_000_000);
  assert.equal(resolveDomCaptureScale(270, 270, 4, 8_000_000), 4);
  assert.throws(
    () => resolveDomCaptureScale(5000, 5000, 2, 8_000_000),
    RangeError,
  );
});
