import test from "node:test";
import assert from "node:assert/strict";
import { classifyUserAgent, createWebSecurityHandler, getWebSecurityHeaders } from "../dist/server.js";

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
