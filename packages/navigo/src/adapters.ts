import type { NavigationAdapter } from "./types.js";
import { resolveNavigationTarget } from "./url.js";

export interface RouterDispatchOptions {
  readonly state?: Readonly<Record<string, unknown>>;
  readonly signal?: AbortSignal;
  readonly scroll?: boolean | ScrollBehavior;
}

export interface RouterAdapterOptions {
  /** Explicit application origin. Recommended when getCurrentUrl returns a relative pathname. */
  readonly origin?: string;
}

/**
 * Framework-neutral router callbacks for Next.js, React Router, Vue Router,
 * TanStack Router, native shells and custom application routers.
 *
 * The host supplies its own route state and action mapping. Navigo owns URL
 * validation, route policy, cancellation, lifecycle hooks and action ordering.
 */
export interface RouterAdapterPort {
  getCurrentUrl(): string;
  push(url: string, options: RouterDispatchOptions): void | Promise<void>;
  replace(url: string, options: RouterDispatchOptions): void | Promise<void>;
  /** Full-document navigation for external destinations or explicit hard routes. */
  hardNavigate?(
    url: string,
    options: { readonly replace: boolean; readonly state?: Readonly<Record<string, unknown>>; readonly signal?: AbortSignal },
  ): void | Promise<void>;
  /** Refreshes the currently rendered route without changing its URL. */
  refresh?(): void | Promise<void>;
  /** Reloads the current document to apply deployment/service-worker updates. */
  hardRefresh?(): void | Promise<void>;
  /** Native history actions used only for transient same-document entries. */
  back?(): void | Promise<void>;
  forward?(): void | Promise<void>;
  pushState?(url: string, state: Readonly<Record<string, unknown>>): void | Promise<void>;
  replaceState?(url: string, state: Readonly<Record<string, unknown>>): void | Promise<void>;
  /** Speculatively loads a validated same-origin route. */
  prefetch?(url: string): void | Promise<void>;
  subscribe?(listener: (url: string) => void): () => void;
  dispose?(): void;
}

/**
 * Adapts framework callbacks to Navigo without importing a framework package.
 * External HTTP(S) URLs are always delegated to hardNavigate and never sent to
 * a client-side router's push/replace implementation.
 */
export function createRouterAdapter(
  router: RouterAdapterPort,
  options: RouterAdapterOptions = {},
): NavigationAdapter {
  if (
    !router ||
    typeof router.getCurrentUrl !== "function" ||
    typeof router.push !== "function" ||
    typeof router.replace !== "function" ||
    (router.subscribe !== undefined && typeof router.subscribe !== "function") ||
    (router.hardNavigate !== undefined && typeof router.hardNavigate !== "function") ||
    (router.refresh !== undefined && typeof router.refresh !== "function") ||
    (router.hardRefresh !== undefined && typeof router.hardRefresh !== "function") ||
    (router.back !== undefined && typeof router.back !== "function") ||
    (router.forward !== undefined && typeof router.forward !== "function") ||
    (router.pushState !== undefined && typeof router.pushState !== "function") ||
    (router.replaceState !== undefined && typeof router.replaceState !== "function") ||
    (router.prefetch !== undefined && typeof router.prefetch !== "function") ||
    (router.dispose !== undefined && typeof router.dispose !== "function")
  ) {
    throw new TypeError("Navigo router adapter requires getCurrentUrl, push and replace callbacks.");
  }

  const currentOrigin = () => {
    let current: URL;
    try {
      current = options.origin
        ? new URL(options.origin)
        : new URL(router.getCurrentUrl());
    } catch {
      throw new TypeError("Pass an absolute HTTP(S) origin when getCurrentUrl() returns a relative path.");
    }
    if (
      (current.protocol !== "http:" && current.protocol !== "https:") ||
      current.username || current.password
    ) throw new TypeError("Navigo router adapter requires a valid HTTP(S) application origin.");
    return current.origin;
  };

  return {
    getCurrentUrl: () => router.getCurrentUrl(),
    async navigate(url, options) {
      if (options.signal?.aborted) {
        const error = new Error("Navigation aborted before router dispatch.");
        error.name = "AbortError";
        throw error;
      }
      const resolved = resolveNavigationTarget(url, currentOrigin());
      if (!resolved) throw new TypeError("Navigo router adapter rejected an unsafe navigation destination.");
      if (resolved.external && options.external !== true) {
        throw new TypeError("External navigation requires external: true.");
      }
      if (options.hard || resolved.external) {
        if (!router.hardNavigate) {
          throw new Error("This router adapter must provide hardNavigate for external or hard navigation.");
        }
        await router.hardNavigate(resolved.url, {
          replace: options.replace,
          state: options.state,
          signal: options.signal,
        });
        return;
      }
      const dispatchOptions: RouterDispatchOptions = {
        state: options.state,
        signal: options.signal,
        scroll: options.scroll,
      };
      if (options.replace) await router.replace(resolved.url, dispatchOptions);
      else await router.push(resolved.url, dispatchOptions);
    },
    ...(router.subscribe ? { subscribe: (listener: (url: string) => void) => router.subscribe!(listener) } : {}),
    ...(router.refresh ? { refresh: () => router.refresh!() } : {}),
    ...(router.hardRefresh ? { hardRefresh: () => router.hardRefresh!() } : {}),
    ...(router.back ? { back: () => router.back!() } : {}),
    ...(router.forward ? { forward: () => router.forward!() } : {}),
    ...(router.pushState ? {
      pushState: (url: string, state: Readonly<Record<string, unknown>>) => {
        const resolved = resolveNavigationTarget(url, currentOrigin());
        if (!resolved || resolved.external) throw new TypeError("Transient history state requires a same-origin URL.");
        return router.pushState!(resolved.url, state);
      },
    } : {}),
    ...(router.replaceState ? {
      replaceState: (url: string, state: Readonly<Record<string, unknown>>) => {
        const resolved = resolveNavigationTarget(url, currentOrigin());
        if (!resolved || resolved.external) throw new TypeError("Transient history state requires a same-origin URL.");
        return router.replaceState!(resolved.url, state);
      },
    } : {}),
    ...(router.prefetch ? { prefetch: (url: string) => router.prefetch!(url) } : {}),
    ...(router.dispose ? { dispose: () => router.dispose!() } : {}),
  };
}

/**
 * Creates an adapter for a router object whose methods resemble push/replace.
 * Supply URL readers and hard navigation explicitly when a router uses a
 * different state model; no framework globals are accessed by this helper.
 */
export const createMappedRouterAdapter = createRouterAdapter;

/** Validates a destination before exposing it to a host router integration. */
export function resolveRouterDestination(target: string, origin: string): string | null {
  return resolveNavigationTarget(target, origin)?.url ?? null;
}
