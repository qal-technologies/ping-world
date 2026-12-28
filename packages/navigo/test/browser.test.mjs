import test from "node:test";
import assert from "node:assert/strict";
import { createHistoryAdapter, createLocationAdapter } from "../dist/browser.js";

function fakeWindow() {
  const target = new EventTarget();
  const calls = [];
  const win = {
    location: {
      origin: "https://example.com", pathname: "/", search: "", hash: "",
      assign(url) { calls.push(["assign", url]); },
      replace(url) { calls.push(["location-replace", url]); },
    },
    history: {
      pushState(state, title, url) { calls.push(["push", state, url]); win.location.pathname = new URL(url, win.location.origin).pathname; },
      replaceState(state, title, url) { calls.push(["replace", state, url]); win.location.pathname = new URL(url, win.location.origin).pathname; },
      back() { calls.push(["back"]); },
    },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    scrollTo() {},
    calls,
  };
  return win;
}

test("history adapter validates origin and emits removable subscriptions", () => {
  const win = fakeWindow();
  const adapter = createHistoryAdapter(win);
  let observed = "";
  const off = adapter.subscribe(url => { observed = url; });
  adapter.navigate("/settings?tab=profile", { replace: false });
  assert.equal(observed, "/settings?tab=profile");
  assert.equal(win.calls[0][0], "push");
  adapter.navigate("//evil.example", { replace: false });
  assert.deepEqual(win.calls[1], ["assign", "https://evil.example/"]);
  assert.throws(() => adapter.navigate("javascript:alert(1)", { replace: false }), /unsafe/i);
  adapter.back();
  assert.equal(win.calls.at(-1)[0], "back");
  off(); off();
});

test("location adapter supports internal and external full-document navigation", () => {
  const win = fakeWindow();
  const adapter = createLocationAdapter(win);
  adapter.navigate("/next", { replace: true });
  assert.deepEqual(win.calls[0], ["location-replace", "/next"]);
  adapter.navigate("https://evil.example", { replace: false });
  assert.deepEqual(win.calls[1], ["assign", "https://evil.example/"]);
  assert.throws(() => adapter.navigate("javascript:alert(1)", { replace: false }), /unsafe/i);
});

test("history and location adapters delegate external HTTP(S) URLs to native navigation", () => {
  const historyWindow = fakeWindow();
  const historyAdapter = createHistoryAdapter(historyWindow);
  historyAdapter.navigate("https://outside.example/path?q=1", { replace: false });
  assert.deepEqual(historyWindow.calls[0], ["assign", "https://outside.example/path?q=1"]);
  historyAdapter.navigate("https://outside.example/replace", { replace: true });
  assert.deepEqual(historyWindow.calls[1], ["location-replace", "https://outside.example/replace"]);

  const locationWindow = fakeWindow();
  const locationAdapter = createLocationAdapter(locationWindow);
  locationAdapter.navigate("https://outside.example/docs", { replace: false });
  assert.deepEqual(locationWindow.calls[0], ["assign", "https://outside.example/docs"]);
});

test("browser adapters require an explicit or available Window", () => {
  assert.throws(() => createHistoryAdapter(undefined), /Window/i);
});
