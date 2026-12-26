const test = require("node:test");
const assert = require("node:assert/strict");
const { detectSharePayload, getShareContentLabel } = require("../../../.pw-core-tests/core/src/sharePayload.js");

test("detects quiz and message URLs without losing query parameters", () => {
  const result = detectSharePayload("https://ping-world.vercel.app/q/abc?source=share");
  assert.equal(result.kind, "url");
  assert.equal(result.qrValue, "https://ping-world.vercel.app/q/abc?source=share");
});

test("recognizes downloadable file links as file references while keeping them QR-shareable", () => {
  const result = detectSharePayload("https://files.example.test/handout.pdf?token=temporary");
  assert.equal(result.kind, "file");
  assert.equal(result.qrValue, "https://files.example.test/handout.pdf?token=temporary");
});

test("does not offer a cross-device QR code for local blob or data URLs", () => {
  assert.equal(detectSharePayload("blob:https://example.test/123").qrValue, null);
  assert.equal(detectSharePayload("data:application/pdf;base64,abc").qrValue, null);
  assert.equal(detectSharePayload("file:///Users/me/handout.pdf").qrValue, null);
  assert.equal(detectSharePayload("C:\\\\Users\\\\me\\\\handout.pdf").qrValue, null);
  assert.equal(detectSharePayload("handout.pdf").qrValue, null);
});

test("detects email, phone, and plain text", () => {
  assert.equal(detectSharePayload("person@example.test").kind, "email");
  assert.equal(detectSharePayload("+1 (555) 123-4567").kind, "phone");
  assert.equal(detectSharePayload("A quiz invitation").kind, "text");
});

test("rejects empty content and labels each kind", () => {
  assert.throws(() => detectSharePayload("  "), /nothing to share/i);
  assert.equal(getShareContentLabel("file"), "File reference");
});

test("keeps large text copyable without attempting an oversized QR code", () => {
  const result = detectSharePayload("x".repeat(2_000));
  assert.equal(result.kind, "text");
  assert.equal(result.value.length, 2_000);
  assert.equal(result.qrValue, null);
});
