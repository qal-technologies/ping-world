const test = require("node:test");
const assert = require("node:assert/strict");
const { createBrowserSecurityAdapter } = require("../../../.pw-platform-tests/platform-web/src/security.js");

function createTargets() {
  const targetDocument = new EventTarget();
  Object.defineProperty(targetDocument, "visibilityState", {
    configurable: true, writable: true, value: "visible",
  });
  Object.defineProperty(targetDocument, "fullscreenElement", {
    configurable: true, writable: true, value: null,
  });
  const targetWindow = new EventTarget();
  Object.defineProperty(targetWindow, "document", { value: targetDocument });
  return { targetWindow, targetDocument };
}

test("browser security adapter reports only observable, content-free signals", () => {
  const { targetWindow, targetDocument } = createTargets();
  const adapter = createBrowserSecurityAdapter({ targetWindow, targetDocument });
  assert.ok(adapter.capabilities.includes("document.visibility"));
  assert.ok(adapter.capabilities.includes("clipboard.events"));
  assert.ok(!adapter.capabilities.some(capability => capability.includes("screenshot")));

  const events = [];
  const controller = new AbortController();
  const cleanup = adapter.connect(signal => events.push(signal), controller.signal);

  targetDocument.visibilityState = "hidden";
  targetDocument.dispatchEvent(new Event("visibilitychange"));
  targetWindow.dispatchEvent(new Event("blur"));
  targetDocument.dispatchEvent(new Event("copy"));
  targetDocument.dispatchEvent(new Event("paste"));
  targetDocument.dispatchEvent(new Event("contextmenu"));
  targetDocument.dispatchEvent(new Event("selectstart"));
  targetWindow.dispatchEvent(new Event("pagehide"));
  targetDocument.fullscreenElement = {};
  targetDocument.dispatchEvent(new Event("fullscreenchange"));

  assert.deepEqual(events.map(event => event.type), [
    "visibility-hidden",
    "window-blur",
    "clipboard-copy",
    "clipboard-paste",
    "context-menu-requested",
    "text-selection-started",
    "page-hidden",
    "fullscreen-entered",
  ]);
  assert.ok(events.every(event => event.source === "browser-session"));
  assert.ok(events.every(event => !("text" in (event.details || {}))));
  cleanup();
  cleanup();
});

test("browser security adapter releases listeners on abort and cleanup", () => {
  const { targetWindow, targetDocument } = createTargets();
  const adapter = createBrowserSecurityAdapter({ targetWindow, targetDocument });
  const events = [];
  const controller = new AbortController();
  adapter.connect(signal => events.push(signal), controller.signal);
  controller.abort();
  targetWindow.dispatchEvent(new Event("blur"));
  targetDocument.dispatchEvent(new Event("copy"));
  assert.equal(events.length, 0);
});

test("browser security adapter can disable event groups and supports explicit targets", () => {
  const { targetWindow, targetDocument } = createTargets();
  const adapter = createBrowserSecurityAdapter({
    targetWindow,
    targetDocument,
    visibility: false,
    focus: false,
    clipboard: false,
    contextMenu: false,
    selection: false,
    pageLifecycle: false,
    fullscreen: false,
  });
  assert.deepEqual(adapter.capabilities, []);
  const events = [];
  const controller = new AbortController();
  const cleanup = adapter.connect(signal => events.push(signal), controller.signal);
  targetDocument.dispatchEvent(new Event("copy"));
  targetWindow.dispatchEvent(new Event("blur"));
  cleanup();
  assert.equal(events.length, 0);
});
