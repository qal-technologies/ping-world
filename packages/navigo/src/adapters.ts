import type { NavigationAdapter } from "./types.js";

/** Framework-neutral router callbacks suitable for Next.js, React Router, Vue, React Native or custom shells. */
export interface RouterAdapterPort {
  getCurrentUrl(): string;
  push(url: string, options: { readonly state?: Readonly<Record<string, unknown>>; readonly signal?: AbortSignal; readonly scroll?: boolean | ScrollBehavior; readonly hard?: boolean }): void | Promise<void>;
  replace(url: string, options: { readonly state?: Readonly<Record<string, unknown>>; readonly signal?: AbortSignal }): void | Promise<void>;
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
      if (options.replace) {
        await router.replace(url, { state: options.state, signal: options.signal, scroll: options.scroll, hard: options.hard });
      } else {
        await router.push(url, { state: options.state, signal: options.signal, scroll: options.scroll, hard: options.hard });
      }
    },
    subscribe: router.subscribe ? listener => router.subscribe!(listener) : undefined,
  };
}
