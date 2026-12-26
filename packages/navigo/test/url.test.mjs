import test from "node:test";
import assert from "node:assert/strict";
import { resolveSafeUrl, appendQueryParams, buildQueryString, matchRoutePattern } from "../dist/index.js";

test("resolves same-origin absolute and relative destinations", () => {
  assert.equal(resolveSafeUrl("/account?tab=profile#bio", "https://example.com"), "/account?tab=profile#bio");
  assert.equal(resolveSafeUrl("https://example.com/a", "https://example.com"), "/a");
  assert.equal(resolveSafeUrl("settings", "https://example.com"), "/settings");
});
test("rejects external, protocol-relative, credentialed and dangerous URLs", () => {
  for (const value of ["https://evil.example/path", "//evil.example", "javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "https://user:pass@example.com", "\\\\evil.example", "/a\\\\b"]) {
    assert.equal(resolveSafeUrl(value, "https://example.com"), null, value);
  }
});
test("query params preserve fragments and existing values", () => {
  assert.equal(appendQueryParams("/path?keep=1#section", { q: "hello world", page: 2, tag: ["a", "b"] }), "/path?keep=1&q=hello+world&page=2&tag=a&tag=b#section");
  assert.equal(buildQueryString({ no: null, empty: undefined, flag: false }), "?flag=false");
});
test("matches exact, named, one-segment and catch-all routes", () => {
  assert.deepEqual(matchRoutePattern("/users/:id", "/users/a%20b"), { matches: true, params: { id: "a b" } });
  assert.equal(matchRoutePattern("/files/*", "/files/report").matches, true);
  assert.equal(matchRoutePattern("/files/*", "/files/a/b").matches, false);
  assert.equal(matchRoutePattern("/files/**", "/files/a/b").matches, true);
  assert.equal(matchRoutePattern("/files/:id", "/files/%E0%A4%A").matches, false);
  assert.equal(matchRoutePattern("/users/:id", "/users/1/extra").matches, false);
});
test("route matching normalizes trailing and duplicate slashes", () => {
  assert.equal(matchRoutePattern("/a//b/", "/a/b").matches, true);
});
