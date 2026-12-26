import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage, createSessionStoragePort } from "../dist/index.js";

test("memory storage is bounded and supports overwrite/removal", () => {
  const storage = new MemoryStorage(2, 10);
  assert.equal(storage.setItem("a", "1"), true);
  storage.setItem("b", "2");
  storage.setItem("c", "3");
  assert.equal(storage.getItem("a"), null);
  assert.equal(storage.getItem("b"), "2");
  assert.equal(storage.setItem("large", "12345678901"), false);
  storage.removeItem("b");
  assert.equal(storage.getItem("b"), null);
});
test("session storage failures fall back to memory without local/cookie/window.name", () => {
  const broken = { getItem(){ throw new Error("denied"); }, setItem(){ throw new Error("denied"); }, removeItem(){ throw new Error("denied"); } };
  const fallback = new MemoryStorage();
  const storage = createSessionStoragePort(broken, fallback);
  assert.equal(storage.setItem("draft", "safe"), true);
  assert.equal(storage.getItem("draft"), "safe");
});
