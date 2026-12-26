import type { NavigationAdapter } from "./types.js";

export interface RouterDispatchOptions {
  readonly state?: Readonly<Record<string, unknown>>;
  readonly signal?: AbortSignal;
  readonly scroll?: boolean | ScrollBehavior;
}

/** Framework-neutral router callbacks for Next.js, other SPAs and native shells. */
export interface RouterAdapterPort {
  getCurrentUrl(): string;
  push(url: string, options: RouterDispatchOptions): void | Promise<void>;
  replace(url: string, options: RouterDispatchOptions): void | Promise<void>;
  /** Optional implementation for requests that must leave the SPA router. */
  hardNavigate?(
    url: string,
    options: { readonly replace: boolean; readonly state?: Readonly<Record<string, unknown>>; readonly signal?: AbortSignal },
  ): void | Promise<void>;
  subscribe?(listener: (url: string) => void): () => void;
}

/**
 * Adapts router callbacks to Navigo without importing a framework package.
 * The host remains responsible for observing its own route changes.
 */
export function createRouterAdapter(router: RouterAdapterPort): NavigationAdapter {
  if (
    !router ||
    typeof router.getCurrentUrl !== "function" ||
    typeof router.push !== "function" ||
    typeof router.replace !== "function" ||
    (router.subscribe !== undefined && typeof router.subscribe !== "function") ||
    (router.hardNavigate !== undefined && typeof router.hardNavigate !== "function")
  ) {
    throw new TypeError("Navigo router adapter requires getCurrentUrl, push and replace callbacks.");
  }

  return {
    getCurrentUrl: () => router.getCurrentUrl(),
    async navigate(url, options) {
      if (options.signal?.aborted) {
        const error = new Error("Navigation aborted before router dispatch.");
        error.name = "AbortError";
        throw error;
      }
      if (options.hard) {
        if (!router.hardNavigate) throw new Error("This router adapter does not support hard navigation.");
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
    subscribe: router.subscribe ? listener => router.subscribe!(listener) : undefined,
  };
}
