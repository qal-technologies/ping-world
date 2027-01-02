import type { NavigationAdapter } from "./types.js";
import { createSessionStoragePort } from "./storage.js";
import { resolveNavigationTarget } from "./url.js";

/** Creates a tab-scoped browser storage adapter with a bounded memory fallback. */
export function createBrowserStoragePort() {
  return createSessionStoragePort();
}

export interface HistoryNavigationAdapter extends NavigationAdapter {
  /** Delegates to the native browser history back operation. */
  back(): void;
  /** Subscribes to back/forward changes and Navigo transitions. */
  listen(listener: (url: string) => void): () => void;
}

/**
 * Creates a same-document History API adapter for vanilla SPA integrations. External HTTP(S) targets use native full-document navigation.
 * It emits a dedicated event after pushState/replaceState; popstate remains
 * reserved for actual browser history traversal.
 */
export function createHistoryAdapter(targetWindow?: Window): HistoryNavigationAdapter {
  const win = targetWindow ?? (typeof window !== "undefined" ? window : undefined);
  if (!win) throw new Error("Navigo history adapter requires a browser Window.");

  const current = () => win.location.pathname + win.location.search + win.location.hash;
  const resolveTarget = (value: string) => {
    const resolved = resolveNavigationTarget(value, win.location.origin);
    if (!resolved) throw new TypeError("Navigo browser adapter rejected an unsafe navigation destination.");
    return resolved;
  };

  return {
    /** Returns the current path, query and fragment. */
    getCurrentUrl: current,

    /** Pushes or replaces a same-origin browser history entry. */
    navigate(url, options) {
      if (options.signal?.aborted) {
        const Exception = (win as Window & typeof globalThis).DOMException ?? globalThis.DOMException;
        throw Exception ? new Exception("Navigation aborted", "AbortError") : new Error("Navigation aborted");
      }
      const resolved = resolveTarget(url);
      const destination = resolved.url;
      if (resolved.external && options.external !== true) {
        throw new TypeError("External navigation requires external: true.");
      }
      if (options.hard || resolved.external) {
        if (options.replace) win.location.replace(destination);
        else win.location.assign(destination);
        return;
      }
      if (options.replace) win.history.replaceState(options.state ?? null, "", destination);
      else win.history.pushState(options.state ?? null, "", destination);
      if (options.scroll !== false && typeof win.scrollTo === "function") {
        try { win.scrollTo({ top: 0, left: 0, behavior: typeof options.scroll === "string" ? options.scroll : "auto" }); } catch { /* optional */ }
      }
      const hostWindow = win as Window & typeof globalThis;
      const CustomEventConstructor = hostWindow.CustomEvent ?? globalThis.CustomEvent;
      const EventConstructor = hostWindow.Event ?? globalThis.Event;
      const event = CustomEventConstructor
        ? new CustomEventConstructor("navigo:navigate", {
            detail: { url: destination, replace: options.replace === true },
          })
        : EventConstructor ? new EventConstructor("navigo:navigate") : null;
      if (event) win.dispatchEvent(event);
    },

    /** Performs a full-document refresh through the browser. */
    hardRefresh() {
      win.location.reload();
    },

    /** Uses the browser's native back stack for transient state entries. */
    back() {
      win.history.back();
    },

    /** Uses the browser's native forward stack for transient state entries. */
    forward() {
      win.history.forward();
    },

    /** Pushes same-document state while keeping Navigo metadata namespaced. */
    pushState(url, state) {
      const resolved = resolveTarget(url);
      if (resolved.external) throw new TypeError("Transient history state requires a same-origin URL.");
      const existing = win.history.state && typeof win.history.state === "object" ? win.history.state as Record<string, unknown> : {};
      win.history.pushState({
        ...existing,
        __navigo: {
          ...(existing.__navigo && typeof existing.__navigo === "object" ? existing.__navigo as Record<string, unknown> : {}),
          ...state,
        },
      }, "", resolved.url);
      const EventConstructor = (win as Window & typeof globalThis).Event ?? globalThis.Event;
      if (EventConstructor) win.dispatchEvent(new EventConstructor("navigo:navigate"));
    },

    /** Replaces same-document state while keeping Navigo metadata namespaced. */
    replaceState(url, state) {
      const resolved = resolveTarget(url);
      if (resolved.external) throw new TypeError("Transient history state requires a same-origin URL.");
      const existing = win.history.state && typeof win.history.state === "object" ? win.history.state as Record<string, unknown> : {};
      win.history.replaceState({
        ...existing,
        __navigo: {
          ...(existing.__navigo && typeof existing.__navigo === "object" ? existing.__navigo as Record<string, unknown> : {}),
          ...state,
        },
      }, "", resolved.url);
      const EventConstructor = (win as Window & typeof globalThis).Event ?? globalThis.Event;
      if (EventConstructor) win.dispatchEvent(new EventConstructor("navigo:navigate"));
    },

    /** Subscribes to browser traversal and Navigo programmatic transitions. */
    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("Navigation listener must be a function.");
      const onChange = (event: Event) => {
        const detail = (event as CustomEvent<{ url?: unknown }>).detail;
        listener(typeof detail?.url === "string" ? detail.url : current());
      };
      win.addEventListener("popstate", onChange);
      win.addEventListener("navigo:navigate", onChange);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        win.removeEventListener("popstate", onChange);
        win.removeEventListener("navigo:navigate", onChange);
      };
    },

    /** Independent subscription helper for UI integrations. */
    listen(listener) {
      if (typeof listener !== "function") throw new TypeError("Navigation listener must be a function.");
      const onChange = (event: Event) => {
        const detail = (event as CustomEvent<{ url?: unknown }>).detail;
        listener(typeof detail?.url === "string" ? detail.url : current());
      };
      win.addEventListener("popstate", onChange);
      win.addEventListener("navigo:navigate", onChange);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        win.removeEventListener("popstate", onChange);
        win.removeEventListener("navigo:navigate", onChange);
      };
    },
  };
}

/**
 * Creates a full-document navigation adapter for static sites and simple pages, including external HTTP(S) destinations.
 * Use only after a NavigationEngine has validated the destination.
 */
export function createLocationAdapter(targetWindow?: Window): NavigationAdapter {
  const win = targetWindow ?? (typeof window !== "undefined" ? window : undefined);
  if (!win) throw new Error("Navigo location adapter requires a browser Window.");
  return {
    /** Returns the current path, query and fragment. */
    getCurrentUrl: () => win.location.pathname + win.location.search + win.location.hash,
    /** Performs a full-document refresh. */
    hardRefresh() {
      win.location.reload();
    },
    /** Performs a same-origin full-document navigation. */
    navigate(url, options) {
      if (options.signal?.aborted) {
        const Exception = (win as Window & typeof globalThis).DOMException ?? globalThis.DOMException;
        throw Exception ? new Exception("Navigation aborted", "AbortError") : new Error("Navigation aborted");
      }
      const destination = resolveNavigationTarget(url, win.location.origin);
      if (!destination) {
        throw new TypeError("Navigo location adapter rejected an unsafe navigation destination.");
      }
      if (destination.external && options.external !== true) {
        throw new TypeError("External navigation requires external: true.");
      }
      if (options.replace) win.location.replace(destination.url);
      else win.location.assign(destination.url);
    },
  };
}
