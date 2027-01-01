import type { SecurityAdapter, SecuritySignal } from "../../security/src/types.js";

export interface BrowserSecurityAdapterOptions {
  /** Observe document visibility transitions when the API is available. */
  readonly visibility?: boolean;
  /** Observe window focus and blur events. */
  readonly focus?: boolean;
  /** Observe copy, cut and paste event attempts without reading clipboard contents. */
  readonly clipboard?: boolean;
  /** Observe context-menu requests. */
  readonly contextMenu?: boolean;
  /** Observe text-selection attempts. */
  readonly selection?: boolean;
  /** Observe pagehide/pageshow lifecycle events. */
  readonly pageLifecycle?: boolean;
  /** Observe browser fullscreen transitions. */
  readonly fullscreen?: boolean;
  /** Explicit targets make the adapter testable and support embedded browser hosts. */
  readonly targetWindow?: Window;
  readonly targetDocument?: Document;
}

const ADAPTER_ID = "browser-session";

/**
 * Creates a browser adapter that reports observable session events without
 * making policy decisions or collecting page, form, clipboard or file content.
 *
 * Browser visibility/focus events are advisory: OS notifications, calls,
 * permission dialogs and browser UI can produce them. Browsers do not expose a
 * reliable general-purpose screenshot-detection API, so no screenshot
 * capability or screenshot signal is advertised here.
 */
export function createBrowserSecurityAdapter(
  options: BrowserSecurityAdapterOptions = {},
): SecurityAdapter {
  const targetWindow =
    options.targetWindow ??
    (typeof window !== "undefined" ? window : undefined);
  const targetDocument = options.targetDocument ?? targetWindow?.document;

  if (!targetWindow && !targetDocument) {
    throw new Error("Browser security monitoring requires a Window or Document target.");
  }

  const monitor = {
    visibility: options.visibility !== false,
    focus: options.focus !== false,
    clipboard: options.clipboard !== false,
    contextMenu: options.contextMenu !== false,
    selection: options.selection !== false,
    pageLifecycle: options.pageLifecycle !== false,
    fullscreen: options.fullscreen !== false,
  };

  const capabilities: string[] = [];
  if (monitor.visibility && targetDocument && "visibilityState" in targetDocument) {
    capabilities.push("document.visibility");
  }
  if (monitor.focus && targetWindow) capabilities.push("window.focus");
  if (monitor.clipboard && targetDocument) capabilities.push("clipboard.events");
  if (monitor.contextMenu && targetDocument) capabilities.push("context-menu.events");
  if (monitor.selection && targetDocument) capabilities.push("selection.events");
  if (monitor.pageLifecycle && targetWindow) capabilities.push("page.lifecycle");
  if (monitor.fullscreen && targetDocument && "fullscreenElement" in targetDocument) {
    capabilities.push("fullscreen.events");
  }

  return {
    id: ADAPTER_ID,
    capabilities: Object.freeze(capabilities),
    connect(emit, signal) {
      if (signal.aborted) return;

      const listeners: Array<{
        target: EventTarget;
        type: string;
        listener: EventListener;
      }> = [];
      let active = true;

      const report = (
        type: string,
        severity: SecuritySignal["severity"],
        event: Event,
        details: Record<string, string | number | boolean> = {},
      ) => {
        if (!active || signal.aborted) return;
        emit({
          type,
          source: ADAPTER_ID,
          severity,
          occurredAt: Date.now(),
          details: { trusted: event.isTrusted, ...details },
        });
      };

      const listen = (
        target: EventTarget | undefined,
        type: string,
        handler: (event: Event) => void,
      ) => {
        if (!target) return;
        const listener: EventListener = (event) => {
          if (active && !signal.aborted) handler(event);
        };
        target.addEventListener(type, listener, true);
        listeners.push({ target, type, listener });
      };

      if (monitor.visibility && targetDocument && "visibilityState" in targetDocument) {
        listen(targetDocument, "visibilitychange", (event) => {
          const hidden = targetDocument.visibilityState === "hidden";
          report(hidden ? "visibility-hidden" : "visibility-visible", hidden ? "low" : "info", event, {
            visibilityState: targetDocument.visibilityState,
          });
        });
      }

      if (monitor.focus && targetWindow) {
        listen(targetWindow, "blur", (event) => report("window-blur", "low", event));
        listen(targetWindow, "focus", (event) => report("window-focus", "info", event));
      }

      if (monitor.clipboard && targetDocument) {
        listen(targetDocument, "copy", (event) => report("clipboard-copy", "low", event));
        listen(targetDocument, "cut", (event) => report("clipboard-cut", "low", event));
        listen(targetDocument, "paste", (event) => report("clipboard-paste", "low", event));
      }

      if (monitor.contextMenu && targetDocument) {
        listen(targetDocument, "contextmenu", (event) => report("context-menu-requested", "info", event));
      }

      if (monitor.selection && targetDocument) {
        listen(targetDocument, "selectstart", (event) => report("text-selection-started", "info", event));
      }

      if (monitor.pageLifecycle && targetWindow) {
        listen(targetWindow, "pagehide", (event) => {
          const persisted = "persisted" in event ? Boolean((event as PageTransitionEvent).persisted) : false;
          report("page-hidden", "medium", event, { persisted });
        });
        listen(targetWindow, "pageshow", (event) => {
          const persisted = "persisted" in event ? Boolean((event as PageTransitionEvent).persisted) : false;
          report("page-shown", "info", event, { persisted });
        });
      }

      if (monitor.fullscreen && targetDocument && "fullscreenElement" in targetDocument) {
        listen(targetDocument, "fullscreenchange", (event) => {
          report(
            targetDocument.fullscreenElement ? "fullscreen-entered" : "fullscreen-exited",
            targetDocument.fullscreenElement ? "info" : "low",
            event,
          );
        });
      }

      const cleanup = () => {
        if (!active) return;
        active = false;
        for (const { target, type, listener } of listeners.splice(0)) {
          target.removeEventListener(type, listener, true);
        }
        signal.removeEventListener("abort", cleanup);
      };

      signal.addEventListener("abort", cleanup, { once: true });
      if (signal.aborted) cleanup();
      return cleanup;
    },
  };
}
