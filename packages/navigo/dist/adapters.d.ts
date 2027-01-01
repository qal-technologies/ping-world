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
    hardNavigate?(url: string, options: {
        readonly replace: boolean;
        readonly state?: Readonly<Record<string, unknown>>;
        readonly signal?: AbortSignal;
    }): void | Promise<void>;
    subscribe?(listener: (url: string) => void): () => void;
}
/**
 * Adapts router callbacks to Navigo without importing a framework package.
 * The host remains responsible for observing its own route changes.
 */
export declare function createRouterAdapter(router: RouterAdapterPort): NavigationAdapter;
//# sourceMappingURL=adapters.d.ts.map