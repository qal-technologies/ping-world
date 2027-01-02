import type { NavigationAdapter } from "@ping-world/navigo/types";
import { resolveNavigationTarget, resolveSafeUrl } from "@ping-world/navigo/url";

export interface NextAppRouterLike {
  push(href: string, options?: { scroll?: boolean }): void | Promise<void>;
  replace(href: string, options?: { scroll?: boolean }): void | Promise<void>;
  refresh?(): void;
  back?(): void;
  forward?(): void;
  prefetch?(href: string): void | Promise<void>;
}

export interface NextNavigationAdapter extends NavigationAdapter {
  /** Removes browser listeners and rejects any navigation still awaiting a route commit. */
  dispose(): void;
}

/**
 * Adapts the Next.js App Router to Navigo's explicit adapter contract.
 *
 * Unlike a thin router.push wrapper, this adapter resolves only after the
 * pathname/search/hash observed by the host changes to the requested URL.
 * Pending work is bounded and can be cancelled through AbortSignal.
 */
export function createNextNavigationAdapter(
  router: NextAppRouterLike,
  targetWindow?: Window,
  timeoutMs = 25_000,
): NextNavigationAdapter {
  const win = targetWindow ?? (typeof window !== "undefined" ? window : undefined);
  if (!win) throw new Error("Navigo's Next adapter requires a browser Window.");
  if (!router || typeof router.push !== "function" || typeof router.replace !== "function") {
    throw new TypeError("Navigo's Next adapter requires push and replace methods.");
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) {
    throw new RangeError("Next adapter timeout must be between 1000 and 60000 milliseconds.");
  }

  type Pending = {
    resolve: () => void;
    reject: (error: unknown) => void;
    timer: ReturnType<typeof setTimeout>;
    signal?: AbortSignal;
    onAbort?: () => void;
    scroll?: boolean | ScrollBehavior;
  };
  const listeners = new Set<(url: string) => void>();
  const pending = new Map<string, Set<Pending>>();
  let disposed = false;

  const currentUrl = () => win.location.pathname + win.location.search + win.location.hash;
  const normalize = (value: string) => {
    const safe = resolveSafeUrl(value, win.location.origin);
    if (!safe) return null;
    const parsed = new URL(safe, win.location.origin);
    return parsed.pathname + parsed.search + parsed.hash;
  };
  const settle = (key: string, entry: Pending, error?: unknown) => {
    const group = pending.get(key);
    group?.delete(entry);
    if (group?.size === 0) pending.delete(key);
    clearTimeout(entry.timer);
    if (entry.signal && entry.onAbort) entry.signal.removeEventListener("abort", entry.onAbort);
    if (error !== undefined) entry.reject(error);
    else entry.resolve();
  };
  const notify = () => {
    if (disposed) return;
    const actual = currentUrl();
    for (const [key, entries] of pending) {
      if (normalize(actual) !== key) continue;
      for (const entry of [...entries]) {
        settle(key, entry);
        if (entry.scroll === "smooth") {
          try { win.scrollTo({ top: 0, left: 0, behavior: "smooth" }); } catch { /* optional scroll enhancement */ }
        }
      }
    }
    for (const listener of listeners) {
      try { listener(actual); } catch { /* One subscriber cannot block the others. */ }
    }
  };
  const onRouteChange = () => notify();
  win.addEventListener("popstate", onRouteChange);
  win.addEventListener("hashchange", onRouteChange);
  win.addEventListener("navigo:next-route-change", onRouteChange);

  return {
    getCurrentUrl: currentUrl,

    navigate(url, options) {
      if (disposed) return Promise.reject(new Error("Next navigation adapter has been disposed."));
      if (options.signal?.aborted) return Promise.reject(new Error("Navigation aborted."));
      const resolved = resolveNavigationTarget(url, win.location.origin);
      if (!resolved) {
        return Promise.reject(new TypeError("Next adapter rejected an unsafe navigation destination."));
      }
      if (resolved.external && options.external !== true) {
        return Promise.reject(new TypeError("External navigation requires external: true."));
      }
      const destination = resolved.url;

      if (options.hard || resolved.external) {
        if (options.replace) win.location.replace(destination);
        else win.location.assign(destination);
        return;
      }
      if (!destination.startsWith("/") || destination.startsWith("//")) {
        return Promise.reject(new TypeError("Next router accepts same-origin absolute paths only."));
      }
      if (normalize(currentUrl()) === destination) return;

      return new Promise<void>((resolve, reject) => {
        const entry: Pending = {
          resolve,
          reject,
          timer: setTimeout(() => settle(destination, entry, new Error("Next route transition timed out.")), timeoutMs),
          signal: options.signal,
          scroll: options.scroll ?? true,
        };
        if (options.signal) {
          entry.onAbort = () => settle(destination, entry, new Error("Navigation aborted."));
          options.signal.addEventListener("abort", entry.onAbort, { once: true });
          if (options.signal.aborted) {
            entry.onAbort();
            return;
          }
        }
        const group = pending.get(destination) ?? new Set<Pending>();
        group.add(entry);
        pending.set(destination, group);

        try {
          const result = options.replace
            ? router.replace(destination, { scroll: options.scroll !== false && options.scroll !== "smooth" })
            : router.push(destination, { scroll: options.scroll !== false && options.scroll !== "smooth" });
          if (result && typeof (result as Promise<void>).then === "function") {
            void Promise.resolve(result).catch(error => settle(destination, entry, error));
          }
        } catch (error) {
          settle(destination, entry, error);
        }
      });
    },

    refresh() {
      if (disposed) return;
      router.refresh?.();
    },

    hardRefresh() {
      if (disposed) return;
      win.location.reload();
    },

    back() {
      if (disposed) return;
      router.back?.();
    },

    forward() {
      if (disposed) return;
      router.forward?.();
    },

    pushState(url, state) {
      if (disposed) return;
      const destination = normalize(url);
      if (!destination) throw new TypeError("Next adapter rejected an unsafe history state URL.");
      const existing = win.history.state && typeof win.history.state === "object" ? win.history.state : {};
      win.history.pushState({
        ...existing,
        __navigo: {
          ...(existing.__navigo && typeof existing.__navigo === "object" ? existing.__navigo : {}),
          ...state,
        },
      }, "", destination);
    },

    replaceState(url, state) {
      if (disposed) return;
      const destination = normalize(url);
      if (!destination) throw new TypeError("Next adapter rejected an unsafe history state URL.");
      const existing = win.history.state && typeof win.history.state === "object" ? win.history.state : {};
      win.history.replaceState({
        ...existing,
        __navigo: {
          ...(existing.__navigo && typeof existing.__navigo === "object" ? existing.__navigo : {}),
          ...state,
        },
      }, "", destination);
    },

    prefetch(url) {
      if (disposed) return;
      const destination = normalize(url);
      if (destination) return router.prefetch?.(destination);
    },

    subscribe(listener) {
      if (disposed) throw new Error("Next navigation adapter has been disposed.");
      if (typeof listener !== "function") throw new TypeError("Navigation listener must be a function.");
      listeners.add(listener);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        listeners.delete(listener);
      };
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      win.removeEventListener("popstate", onRouteChange);
      win.removeEventListener("hashchange", onRouteChange);
      win.removeEventListener("navigo:next-route-change", onRouteChange);
      for (const [key, entries] of pending) {
        for (const entry of [...entries]) settle(key, entry, new Error("Next navigation adapter disposed."));
      }
      listeners.clear();
    },
  };
}
