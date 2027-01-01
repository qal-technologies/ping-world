import test from "node:test";
import assert from "node:assert/strict";
import { resolveSafeUrl, appendQueryParams, buildQueryString, matchRoutePattern, validateRoutePattern, isUnsafeNavigationScheme } from "../dist/index.js";

test("resolves same-origin absolute and relative destinations", () => {
  assert.equal(resolveSafeUrl("/account?tab=profile#bio", "https://example.com"), "/account?tab=profile#bio");
  assert.equal(resolveSafeUrl("https://example.com/a", "https://example.com"), "/a");
  assert.equal(resolveSafeUrl("settings", "https://example.com"), "/settings");
});

test("detects dangerous browser navigation schemes, including leading whitespace", () => {
  for (const value of [
    "javascript:alert(1)",
    "  javascript:alert(1)",
    "\tJaVaScRiPt:alert(1)",
    "\nvbscript:msgbox(1)",
    "data:text/html,hello",
    "java" + String.fromCharCode(10) + "script:alert(1)",
    "file:///etc/passwd",
  ]) assert.equal(isUnsafeNavigationScheme(value), true, value);
  for (const value of ["/dashboard", "https://example.com/path", "mailto:user@example.com"]) {
    assert.equal(isUnsafeNavigationScheme(value), false, value);
  }
});

test("rejects external, protocol-relative, credentialed and dangerous URLs", () => {
  for (const value of [
    "https://evil.example/path", "//evil.example", "///evil.example",
    "javascript:alert(1)", "data:text/html,x", "blob:https://example.com/x",
    "file:///etc/passwd", "https://user:pass@example.com", "\\\\evil.example",
    "/a\\\\b", "/safe/%2fadmin", "/safe/%5cadmin", "/safe/%0aheader",
  ]) assert.equal(resolveSafeUrl(value, "https://example.com"), null, value);
  assert.equal(resolveSafeUrl("/x", "https://user:pass@example.com"), null);
});

test("resolves safe external HTTP(S) URLs separately from internal routes", async () => {
  const { resolveNavigationTarget } = await import("../dist/index.js");
  assert.deepEqual(
    resolveNavigationTarget("https://outside.example/docs?q=1#top", "https://example.com"),
    { url: "https://outside.example/docs?q=1#top", external: true },
  );
  assert.deepEqual(
    resolveNavigationTarget("//cdn.example/assets", "https://example.com"),
    { url: "https://cdn.example/assets", external: true },
  );
  assert.deepEqual(
    resolveNavigationTarget("https://example.com/profile", "https://example.com"),
    { url: "/profile", external: false },
  );
  for (const target of [
    "https://user:pass@outside.example/",
    "javascript:alert(1)",
    "data:text/html,hello",
    "https://outside.example/%2fadmin",
    "https://outside.example/a/../admin",
    "///outside.example/path",
  ]) {
    assert.equal(resolveNavigationTarget(target, "https://example.com"), null, target);
  }
});

test("query params preserve fragments and existing values", () => {
  assert.equal(
    appendQueryParams("/path?keep=1#section", { q: "hello world", page: 2, tag: ["a", "b"] }),
    "/path?keep=1&q=hello+world&page=2&tag=a&tag=b#section",
  );
  assert.equal(buildQueryString({ no: null, empty: undefined, flag: false }), "?flag=false");
});

test("query builders reject excessive and malformed inputs", () => {
  assert.throws(() => buildQueryString(Object.fromEntries(Array.from({ length: 101 }, (_, i) => ["k" + i, "v"]))), /too many/i);
  assert.throws(() => buildQueryString({ q: Number.POSITIVE_INFINITY }), /finite/i);
  assert.throws(() => buildQueryString({ q: "x".repeat(5000) }), /long/i);
  assert.throws(() => appendQueryParams("/x", { q: Array(101).fill("x") }), /too many/i);
});

test("matches exact, named, one-segment and catch-all routes", () => {
  assert.deepEqual(matchRoutePattern("/users/:id", "/users/a%20b"), { matches: true, params: { id: "a b" } });
  assert.equal(matchRoutePattern("/files/*", "/files/report").matches, true);
  assert.equal(matchRoutePattern("/files/*", "/files/a/b").matches, false);
  assert.equal(matchRoutePattern("/files/**", "/files/a/b").matches, true);
  assert.equal(matchRoutePattern("/files/:id", "/files/%E0%A4%A").matches, false);
  assert.equal(matchRoutePattern("/users/:id", "/users/1/extra").matches, false);
});

test("route matching normalizes duplicate/trailing slashes and rejects unsafe catch-all patterns", () => {
  assert.equal(matchRoutePattern("/a//b/", "/a/b").matches, true);
  assert.equal(matchRoutePattern("/files/**/edit", "/files/a/edit").matches, false);
  assert.equal(matchRoutePattern("/users/:__proto__", "/users/x").matches, false);
  assert.equal(matchRoutePattern("/users/:id", "/users/a%2Fb").matches, false);
});


test("rejects non-origin bases and encoded or normalized traversal segments", () => {
  assert.equal(resolveSafeUrl("/safe", "https://example.com/app"), null);
  for (const value of [
    "/%2e%2e/admin",
    "/%252e%252e/admin",
    "/safe/%252fadmin",
    "/safe/%255cadmin",
    "/safe/%00value",
    "https://example.com/a/../admin",
  ]) {
    assert.equal(resolveSafeUrl(value, "https://example.com"), null, value);
  }
});

test("bounds query keys and serialized query output", () => {
  assert.throws(() => buildQueryString({ ["bad\nkey"]: "value" }), /key/i);
  assert.throws(() => buildQueryString({ q: "x".repeat(4096), r: "y".repeat(4096) }), /too long/i);
});


test("supports explicitly configured URL bounds without silently exceeding defaults", () => {
  const longPath = "/" + "x".repeat(9000);
  assert.equal(resolveSafeUrl(longPath, "https://example.com"), null);
  assert.equal(resolveSafeUrl(longPath, "https://example.com", 10000), longPath);
  assert.equal(resolveSafeUrl(longPath, "https://example.com", 9000), null);
});

test("validates route patterns before compatibility registries mutate", () => {
  for (const pattern of ["/files/**/edit", "/files/*tail", "/users/:id/:id", "/users/:__proto__", "//external/path", "/bad/%2fsegment", "/bad/.."]) {
    assert.throws(() => validateRoutePattern(pattern), undefined, pattern);
  }
  assert.doesNotThrow(() => validateRoutePattern("/users/:userId/files/**"));
  assert.doesNotThrow(() => validateRoutePattern("/"));
});
