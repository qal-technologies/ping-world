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
      reload() { calls.push(["reload"]); },
    },
    history: {
      state: null,
      pushState(state, title, url) { calls.push(["push", state, url]); win.history.state = state; win.location.pathname = new URL(url, win.location.origin).pathname; },
      replaceState(state, title, url) { calls.push(["replace", state, url]); win.history.state = state; win.location.pathname = new URL(url, win.location.origin).pathname; },
      back() { calls.push(["back"]); },
      forward() { calls.push(["forward"]); },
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
  adapter.navigate("//evil.example", { replace: false, external: true });
  assert.deepEqual(win.calls[1], ["assign", "https://evil.example/"]);
  assert.throws(() => adapter.navigate("javascript:alert(1)", { replace: false }), /unsafe/i);
  adapter.back();
  assert.equal(win.calls.at(-1)[0], "back");
  off(); off();
});

test("location adapter supports internal full-document navigation and requires explicit external opt-in", () => {
  const win = fakeWindow();
  const adapter = createLocationAdapter(win);
  adapter.navigate("/next", { replace: true });
  assert.deepEqual(win.calls[0], ["location-replace", "/next"]);
  adapter.navigate("https://evil.example", { replace: false, external: true });
  assert.deepEqual(win.calls[1], ["assign", "https://evil.example/"]);
  assert.throws(() => adapter.navigate("javascript:alert(1)", { replace: false }), /unsafe/i);
});

test("history and location adapters delegate external HTTP(S) URLs to native navigation", () => {
  const historyWindow = fakeWindow();
  const historyAdapter = createHistoryAdapter(historyWindow);
  assert.throws(() => historyAdapter.navigate("https://outside.example/path?q=1", { replace: false }), /external: true/);
  historyAdapter.navigate("https://outside.example/path?q=1", { replace: false, external: true });
  assert.deepEqual(historyWindow.calls[0], ["assign", "https://outside.example/path?q=1"]);
  historyAdapter.navigate("https://outside.example/replace", { replace: true, external: true });
  assert.deepEqual(historyWindow.calls[1], ["location-replace", "https://outside.example/replace"]);

  const locationWindow = fakeWindow();
  const locationAdapter = createLocationAdapter(locationWindow);
  assert.throws(() => locationAdapter.navigate("https://outside.example/docs", { replace: false }), /external: true/);
  locationAdapter.navigate("https://outside.example/docs", { replace: false, external: true });
  assert.deepEqual(locationWindow.calls[0], ["assign", "https://outside.example/docs"]);
});

test("history adapter exposes namespaced transient state and guarded host actions", () => {
  const win = fakeWindow();
  const adapter = createHistoryAdapter(win);
  adapter.pushState("/", { activeDialog: "file-viewer" });
  assert.equal(win.history.state.__navigo.activeDialog, "file-viewer");
  adapter.replaceState("/", { activeDialog: "quiz-builder" });
  assert.equal(win.history.state.__navigo.activeDialog, "quiz-builder");
  adapter.back();
  adapter.forward();
  adapter.hardRefresh();
  assert.equal(win.calls.at(-3)[0], "back");
  assert.equal(win.calls.at(-2)[0], "forward");
  assert.equal(win.calls.at(-1)[0], "reload");
});

test("browser adapters require an explicit or available Window", () => {
  assert.throws(() => createHistoryAdapter(undefined), /Window/i);
});
