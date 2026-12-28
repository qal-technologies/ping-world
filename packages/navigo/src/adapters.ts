import type { NavigationAdapter } from "./types.js";
import { isExternalNavigationTarget, resolveNavigationTarget } from "./url.js";

export interface RouterDispatchOptions {
  readonly state?: Readonly<Record<string, unknown>>;
  readonly signal?: AbortSignal;
  readonly scroll?: boolean | ScrollBehavior;
}

export interface RouterActionOptions {
  readonly signal?: AbortSignal;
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
  /** Optional native back/forward actions for host-managed history. */
  back?(options?: RouterActionOptions): void | Promise<void>;
  forward?(options?: RouterActionOptions): void | Promise<void>;
  /** Refreshes the currently rendered route without changing its URL. */
  refresh?(options?: RouterActionOptions): void | Promise<void>;
  /** Speculatively loads a validated same-origin route. */
  prefetch?(url: string): void | Promise<void>;
  subscribe?(listener: (url: string) => void): () => void;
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
    (router.back !== undefined && typeof router.back !== "function") ||
    (router.forward !== undefined && typeof router.forward !== "function") ||
    (router.refresh !== undefined && typeof router.refresh !== "function") ||
    (router.prefetch !== undefined && typeof router.prefetch !== "function")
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
      const external = isExternalNavigationTarget(url, currentOrigin());
      if (options.hard || external) {
        if (!router.hardNavigate) {
          throw new Error("This router adapter must provide hardNavigate for external or hard navigation.");
        }
        await router.hardNavigate(url, {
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
      if (options.replace) await router.replace(url, dispatchOptions);
      else await router.push(url, dispatchOptions);
    },
    ...(router.subscribe ? { subscribe: (listener: (url: string) => void) => router.subscribe!(listener) } : {}),
    ...(router.refresh ? { refresh: () => router.refresh!() } : {}),
    ...(router.prefetch ? { prefetch: (url: string) => router.prefetch!(url) } : {}),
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
