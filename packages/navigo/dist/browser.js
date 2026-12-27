import { createSessionStoragePort } from "./storage.js";
import { resolveSafeUrl } from "./url.js";
/** Creates a tab-scoped browser storage adapter with a bounded memory fallback. */
export function createBrowserStoragePort() {
    return createSessionStoragePort();
}
/**
 * Creates a same-document History API adapter for vanilla SPA integrations.
 * It emits a dedicated event after pushState/replaceState; popstate remains
 * reserved for actual browser history traversal.
 */
export function createHistoryAdapter(targetWindow) {
    const win = targetWindow ?? (typeof window !== "undefined" ? window : undefined);
    if (!win)
        throw new Error("Navigo history adapter requires a browser Window.");
    const current = () => win.location.pathname + win.location.search + win.location.hash;
    const safePath = (value) => {
        const resolved = resolveSafeUrl(value, win.location.origin);
        if (typeof value !== "string" || !resolved || !value.startsWith("/") || value.startsWith("//")) {
            throw new TypeError("Navigo browser adapter accepts only safe absolute-path same-origin URLs.");
        }
        return resolved;
    };
    return {
        /** Returns the current path, query and fragment. */
        getCurrentUrl: current,
        /** Pushes or replaces a same-origin browser history entry. */
        navigate(url, options) {
            if (options.signal?.aborted) {
                const Exception = win.DOMException ?? globalThis.DOMException;
                throw Exception ? new Exception("Navigation aborted", "AbortError") : new Error("Navigation aborted");
            }
            const destination = safePath(url);
            if (options.hard) {
                if (options.replace)
                    win.location.replace(destination);
                else
                    win.location.assign(destination);
                return;
            }
            if (options.replace)
                win.history.replaceState(options.state ?? null, "", destination);
            else
                win.history.pushState(options.state ?? null, "", destination);
            if (options.scroll !== false && typeof win.scrollTo === "function") {
                try {
                    win.scrollTo({ top: 0, left: 0, behavior: typeof options.scroll === "string" ? options.scroll : "auto" });
                }
                catch { /* optional */ }
            }
            const hostWindow = win;
            const CustomEventConstructor = hostWindow.CustomEvent ?? globalThis.CustomEvent;
            const EventConstructor = hostWindow.Event ?? globalThis.Event;
            const event = CustomEventConstructor
                ? new CustomEventConstructor("navigo:navigate", {
                    detail: { url: destination, replace: options.replace === true },
                })
                : EventConstructor ? new EventConstructor("navigo:navigate") : null;
            if (event)
                win.dispatchEvent(event);
        },
        /** Uses the browser's native back stack. */
        back() {
            win.history.back();
        },
        /** Subscribes to browser traversal and Navigo programmatic transitions. */
        subscribe(listener) {
            if (typeof listener !== "function")
                throw new TypeError("Navigation listener must be a function.");
            const onChange = (event) => {
                const detail = event.detail;
                listener(typeof detail?.url === "string" ? detail.url : current());
            };
            win.addEventListener("popstate", onChange);
            win.addEventListener("navigo:navigate", onChange);
            let active = true;
            return () => {
                if (!active)
                    return;
                active = false;
                win.removeEventListener("popstate", onChange);
                win.removeEventListener("navigo:navigate", onChange);
            };
        },
        /** Independent subscription helper for UI integrations. */
        listen(listener) {
            if (typeof listener !== "function")
                throw new TypeError("Navigation listener must be a function.");
            const onChange = (event) => {
                const detail = event.detail;
                listener(typeof detail?.url === "string" ? detail.url : current());
            };
            win.addEventListener("popstate", onChange);
            win.addEventListener("navigo:navigate", onChange);
            let active = true;
            return () => {
                if (!active)
                    return;
                active = false;
                win.removeEventListener("popstate", onChange);
                win.removeEventListener("navigo:navigate", onChange);
            };
        },
    };
}
/**
 * Creates a full-document navigation adapter for static sites and simple pages.
 * Use only after a NavigationEngine has validated the destination.
 */
export function createLocationAdapter(targetWindow) {
    const win = targetWindow ?? (typeof window !== "undefined" ? window : undefined);
    if (!win)
        throw new Error("Navigo location adapter requires a browser Window.");
    return {
        /** Returns the current path, query and fragment. */
        getCurrentUrl: () => win.location.pathname + win.location.search + win.location.hash,
        /** Performs a same-origin full-document navigation. */
        navigate(url, options) {
            if (options.signal?.aborted) {
                const Exception = win.DOMException ?? globalThis.DOMException;
                throw Exception ? new Exception("Navigation aborted", "AbortError") : new Error("Navigation aborted");
            }
            const destination = resolveSafeUrl(url, win.location.origin);
            if (!destination || !url.startsWith("/") || url.startsWith("//")) {
                throw new TypeError("Navigo location adapter accepts only safe same-origin paths; destinations on another origin are rejected.");
            }
            if (options.replace)
                win.location.replace(destination);
            else
                win.location.assign(destination);
        },
    };
}
//# sourceMappingURL=browser.js.map