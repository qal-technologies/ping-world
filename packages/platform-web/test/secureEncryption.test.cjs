const test = require("node:test");
const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const { encryptText, decryptText } = require("../../../.pw-platform-tests/platform-web/src/secureEncryption.js");

test("AES-256-GCM round-trips Unicode and multiline text", async () => {
  const original = "Ping World 🔐\nSensitive notes: café, 東京, and العربية.";
  const payload = await encryptText(original, "a sufficiently long test passphrase");
  assert.match(payload, /^PWENC1\./);
  assert.equal(await decryptText(payload, "a sufficiently long test passphrase"), original);
});

test("encryption uses a fresh salt and IV for identical plaintext", async () => {
  const first = await encryptText("same text", "same passphrase");
  const second = await encryptText("same text", "same passphrase");
  assert.notEqual(first, second);
});

test("wrong passwords and modified ciphertext fail authentication", async () => {
  const payload = await encryptText("do not alter", "correct passphrase");
  await assert.rejects(() => decryptText(payload, "wrong passphrase"));

  const changed = payload.slice(0, -1) + (payload.endsWith("A") ? "B" : "A");
  await assert.rejects(() => decryptText(changed, "correct passphrase"));
});

test("malformed or unsupported payloads are rejected before decryption", async () => {
  await assert.rejects(() => decryptText("not-a-payload", "password"));
  await assert.rejects(() => decryptText("PWENC1.eyJmb3JtYXQiOiJvdGhlciJ9", "password"));
});

test("new encryption rejects short passphrases", async () => {
  await assert.rejects(() => encryptText("sensitive", "short"));
});
