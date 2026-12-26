import type { NavigationAdapter } from "./types.js";
import { createSessionStoragePort } from "./storage.js";

/** Creates a tab-scoped browser storage adapter with an in-memory fallback. */
export function createBrowserStoragePort() {
  return createSessionStoragePort();
}

/**
 * Creates a same-document History API adapter for vanilla SPA integrations.
 * It emits a dedicated event after pushState/replaceState; it does not fake
 * popstate, which is reserved for actual browser history traversal.
 */
export function createHistoryAdapter(
  win: Window = window,
): NavigationAdapter {
  return {
    getCurrentUrl: () => win.location.pathname + win.location.search + win.location.hash,
    navigate(url, options) {
      if (options.signal?.aborted) throw new DOMException("Navigation aborted", "AbortError");
      if (options.replace) win.history.replaceState(options.state ?? null, "", url);
      else win.history.pushState(options.state ?? null, "", url);
      win.dispatchEvent(new CustomEvent("navigo:navigate", { detail: { url, replace: options.replace } }));
    },
    subscribe(listener) {
      const onPopState = () => listener(win.location.pathname + win.location.search + win.location.hash);
      win.addEventListener("popstate", onPopState);
      return () => win.removeEventListener("popstate", onPopState);
    },
  };
}

/** Creates a full-document navigation adapter for static sites and simple pages. */
export function createLocationAdapter(
  win: Window = window,
): NavigationAdapter {
  return {
    getCurrentUrl: () => win.location.pathname + win.location.search + win.location.hash,
    navigate(url, options) {
      if (options.signal?.aborted) throw new DOMException("Navigation aborted", "AbortError");
      if (options.replace) win.location.replace(url);
      else win.location.assign(url);
    },
  };
}
