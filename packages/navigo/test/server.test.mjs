import test from "node:test";
import assert from "node:assert/strict";
import { classifyUserAgent, createWebSecurityHandler, getWebSecurityHeaders, isPathWithinPrefix, applyWebSecurityHeaders, withNavigoServer, isPathWithinPrefix } from "../dist/server.js";

test("user-agent classification is passive and does not verify crawler identity", () => {
  const absent = classifyUserAgent(null);
  assert.equal(absent.isBot, false);
  assert.equal(absent.classification, "unknown_bot");
  const google = classifyUserAgent("Googlebot/2.1");
  assert.equal(google.classification, "search_engine");
  assert.match(google.reasons[0], /not verified/i);
  assert.equal(classifyUserAgent("python-requests/2.31").classification, "human");
});
test("server handler does not block ordinary HTTP clients by default", async () => {
  const handler = createWebSecurityHandler();
  assert.equal(await handler(new Request("https://example.com", { headers: { "user-agent": "python-requests/2.31" } })), null);
  assert.equal(await handler(new Request("https://example.com")), null);
});
test("explicit user-agent block patterns are opt-in", async () => {
  const handler = createWebSecurityHandler({ blockedUserAgentPatterns: [/^bad-scanner/i] });
  assert.equal((await handler(new Request("https://example.com", { headers: { "user-agent": "bad-scanner" } })))?.status, 403);
  assert.equal(await handler(new Request("https://example.com", { headers: { "user-agent": "good-client" } })), null);
});
test("authorization callback failures deny access and cannot fail open", async () => {
  const handler = createWebSecurityHandler({ authorize: async () => { throw new Error("auth service down"); } });
  assert.equal((await handler(new Request("https://example.com/private")))?.status, 403);
});
test("noindex path matching respects segment boundaries and HSTS is opt-in", () => {
  const request = new Request("https://example.com/settings/profile");
  const headers = getWebSecurityHeaders(request, { noIndexPaths: ["/settings"], securityHeaders: true });
  assert.equal(headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");
  assert.equal(headers.get("Strict-Transport-Security"), null);
  const falsePositive = getWebSecurityHeaders(new Request("https://example.com/settings-old"), { noIndexPaths: ["/settings"] });
  assert.equal(falsePositive.get("X-Robots-Tag"), null);
});

test("authorization can be scoped to route prefixes and server exceptions fail closed", async () => {
  let calls = 0;
  const handler = createWebSecurityHandler({
    authorizePaths: ["/admin"],
    authorize: () => { calls++; return false; },
  });

  const denied = await handler(new Request("https://example.com/admin/users"));
  assert.equal(denied?.status, 403);
  const before = calls;
  assert.equal(await handler(new Request("https://example.com/adminish")), null);
  assert.equal(calls, before);
});

test("path-prefix matching is segment-aware", () => {
  assert.equal(isPathWithinPrefix("/admin/users", "/admin"), true);
  assert.equal(isPathWithinPrefix("/adminish", "/admin"), false);
});

test("response header helper preserves host response body and status", async () => {
  const request = new Request("https://example.com/private");
  const response = new Response("payload", { status: 202, headers: { "X-Host": "yes" } });
  const decorated = applyWebSecurityHeaders(response, request, { noIndexPaths: ["/private"] });
  assert.equal(decorated.status, 202);
  assert.equal(decorated.headers.get("X-Host"), "yes");
  assert.equal(decorated.headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");
  assert.equal(await decorated.text(), "payload");
});

test("Fetch wrapper denies before invoking host handler", async () => {
  let called = false;
  const app = withNavigoServer(async () => { called = true; return new Response("ok"); }, {
    authorize: () => false,
    deniedStatus: 404,
  });
  const response = await app(new Request("https://example.com/private"));
  assert.equal(response.status, 404);
  assert.equal(called, false);
});


test("path policies normalize harmless encoding and reject encoded separators", () => {
  assert.equal(isPathWithinPrefix("/%73ettings/profile", "/settings"), true);
  assert.equal(isPathWithinPrefix("/settings-old", "/settings"), false);
  assert.equal(isPathWithinPrefix("/settings%2fadmin", "/settings"), false);
  assert.equal(isPathWithinPrefix("/settings/%252e%252e/admin", "/settings"), false);
  assert.equal(isPathWithinPrefix("/settings/profile", "/settings/"), true);
});


test("invalid authorization path configuration fails during handler creation", () => {
  assert.throws(
    () => createWebSecurityHandler({
      authorize: () => true,
      authorizePaths: ["settings"],
    }),
    /authorizePaths/i
  );
  assert.throws(
    () => createWebSecurityHandler({
      authorize: () => true,
      authorizePaths: ["/private%2fadmin"],
    }),
    /authorizePaths/i
  );
});
