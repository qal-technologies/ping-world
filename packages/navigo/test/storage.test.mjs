import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage, createSessionStoragePort } from "../dist/index.js";

test("memory storage is bounded LRU and supports overwrite/removal", () => {
  const storage = new MemoryStorage(2, 10);
  assert.equal(storage.setItem("a", "1"), true);
  storage.setItem("b", "2");
  assert.equal(storage.getItem("a"), "1"); // a becomes most recently used
  storage.setItem("c", "3");
  assert.equal(storage.getItem("b"), null);
  assert.equal(storage.getItem("a"), "1");
  assert.equal(storage.setItem("large", "12345678901"), false);
  storage.removeItem("a");
  assert.equal(storage.getItem("a"), null);
  assert.equal(storage.size, 1);
});

test("memory storage rejects invalid bounds", () => {
  assert.throws(() => new MemoryStorage(0, 10), /maxEntries/i);
  assert.throws(() => new MemoryStorage(10, 0), /maxValueLength/i);
});

test("session storage failures fall back to memory without local/cookie/window.name", () => {
  const broken = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("denied"); },
    removeItem() { throw new Error("denied"); },
  };
  const fallback = new MemoryStorage();
  const storage = createSessionStoragePort(broken, fallback);
  assert.equal(storage.setItem("draft", "safe"), true);
  assert.equal(storage.getItem("draft"), "safe");
  storage.removeItem("draft");
  assert.equal(storage.getItem("draft"), null);
});

test("fallback storage exceptions are contained", () => {
  const broken = {
    getItem() { throw new Error("broken"); },
    setItem() { throw new Error("broken"); },
    removeItem() { throw new Error("broken"); },
  };
  const storage = createSessionStoragePort(broken, broken);
  assert.equal(storage.getItem("x"), null);
  assert.equal(storage.setItem("x", "y"), false);
  assert.doesNotThrow(() => storage.removeItem("x"));
});


test("memory storage rejects unreasonable capacity configuration", () => {
  assert.throws(() => new MemoryStorage(10001, 64), /maxEntries/i);
  assert.throws(() => new MemoryStorage(10, 1000001), /maxValueLength/i);
});
