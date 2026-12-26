const test = require("node:test");
const assert = require("node:assert/strict");
const {
  selectSupportedVideoMimeType,
  validateVideoTrimRange,
  isSupportedVideoFile,
} = require("../../../.pw-platform-tests/platform-web/src/videoEditing.js");

test("video MIME selection uses the first supported browser encoder", () => {
  const supported = new Set(["video/webm;codecs=vp8,opus", "video/webm"]);
  assert.equal(
    selectSupportedVideoMimeType((type) => supported.has(type)),
    "video/webm;codecs=vp8,opus",
  );
  assert.equal(selectSupportedVideoMimeType(() => false), null);
});

test("video trim validation rejects invalid and out-of-bounds ranges", () => {
  assert.doesNotThrow(() => validateVideoTrimRange({ startTime: 1, endTime: 3 }, 5));
  assert.throws(() => validateVideoTrimRange({ startTime: -1, endTime: 3 }, 5), /valid video trim range/i);
  assert.throws(() => validateVideoTrimRange({ startTime: 3, endTime: 3 }, 5), /valid video trim range/i);
  assert.throws(() => validateVideoTrimRange({ startTime: 1, endTime: 6 }, 5), /valid video trim range/i);
  assert.throws(() => validateVideoTrimRange({ startTime: 1, endTime: 3 }, Number.NaN), /valid video trim range/i);
});

test("video file routing rejects empty and non-video files", () => {
  assert.equal(isSupportedVideoFile({ name: "clip.mp4", type: "video/mp4", size: 100 }), true);
  assert.equal(isSupportedVideoFile({ name: "clip.mp4", type: "video/mp4", size: 0 }), false);
  assert.equal(isSupportedVideoFile({ name: "photo.png", type: "image/png", size: 100 }), false);
});
