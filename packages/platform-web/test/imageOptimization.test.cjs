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
