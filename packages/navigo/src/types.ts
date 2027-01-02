/** Framework-independent public contracts for Navigo. */

/** A navigation destination. HTTP(S) external origins are supported through hard-navigation adapters. */
export type NavigationTarget = string | URL;

/** URL components retained when navigating. */
export interface NavigationLocation {
  readonly href: string;
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
  readonly origin: string;
}

/** Explicit outcomes prevent callers confusing blocked navigation with success. */
export type NavigationFailureReason =
  | "invalid-target"
  | "blocked"
  | "cancelled"
  | "redirect-loop"
  | "timeout"
  | "adapter-unavailable"
  | "adapter-error";

export type NavigationResult =
  | { readonly ok: true; readonly url: string; readonly external?: boolean; readonly redirectedFrom?: readonly string[] }
  | { readonly ok: false; readonly reason: NavigationFailureReason; readonly url?: string; readonly redirectTo?: string; readonly redirectChain?: readonly string[]; readonly error?: unknown };

/** Primitive query values supported by the URL builder. */
export type QueryValue = string | number | boolean | readonly (string | number | boolean)[] | null | undefined;
export type QueryParams = Readonly<Record<string, QueryValue>>;

/** Safe route parameters extracted from a pattern. */
export type RouteParams = Readonly<Record<string, string>>;

/** Navigation guard context. */
export interface NavigationContext {
  readonly to: string;
  readonly from: string;
  readonly signal: AbortSignal;
  readonly params?: RouteParams;
  readonly meta?: Readonly<Record<string, unknown>>;
}

/** A route guard returns true to allow, false to deny, or a same-origin path to redirect. */
export type RouteGuard = (context: NavigationContext) => boolean | string | Promise<boolean | string>;

/** Adapter supplied by a router/framework. Navigo never assumes a global router. */
export interface NavigationAdapter {
  getCurrentUrl(): string;
  navigate(
    url: string,
    options: { readonly replace: boolean; readonly state?: Readonly<Record<string, unknown>>; readonly signal?: AbortSignal; readonly scroll?: boolean | ScrollBehavior; readonly hard?: boolean; readonly external?: boolean },
  ): void | Promise<void>;
  /** Optional location subscription for browser back/forward and host-router changes. */
  subscribe?(listener: (url: string) => void): () => void;
  /** Optional soft refresh action for the active route. */
  refresh?(): void | Promise<void>;
  /** Optional full-document refresh for service-worker and deployment updates. */
  hardRefresh?(): void | Promise<void>;
  /** Optional native history actions for transient same-document state entries. */
  back?(): void | Promise<void>;
  forward?(): void | Promise<void>;
  /** Pushes or replaces a same-document history state without changing route policy. */
  pushState?(url: string, state: Readonly<Record<string, unknown>>): void | Promise<void>;
  replaceState?(url: string, state: Readonly<Record<string, unknown>>): void | Promise<void>;
  /** Optional speculative prefetch for validated same-origin destinations. */
  prefetch?(url: string): void | Promise<void>;
  /** Releases adapter-owned subscriptions and resources when replaced or disposed. */
  dispose?(): void;
}

/** Storage interface; implementations must be scoped and best-effort. */
export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): boolean;
  removeItem(key: string): void;
}

/** Configuration for an isolated NavigationEngine instance. */
export interface NavigationEngineOptions {
  readonly origin: string;
  /** Optional application mount path, e.g. /console. Navigo prefixes local destinations once. */
  readonly basePath?: string;
  readonly defaultRoute?: string;
  readonly storage?: StoragePort;
  readonly storagePrefix?: string;
  readonly maxHistoryEntries?: number;
  /** Maximum number of registered route rules. Defaults to 512. */
  readonly maxRouteRules?: number;
  /** Maximum number of characters allowed in a navigable URL. Defaults to 8192. */
  readonly maxUrlLength?: number;
  readonly maxRedirects?: number;
  readonly guardTimeoutMs?: number;
  /** Maximum time an adapter may take to commit a navigation. Defaults to 30000 ms. */
  readonly navigationTimeoutMs?: number;
  readonly adapter?: NavigationAdapter;
}

/** Options for one navigation. */
export interface NavigateOptions {
  readonly replace?: boolean;
  readonly state?: Readonly<Record<string, unknown>>;
  readonly params?: QueryParams;
  /** Ask the adapter to avoid its SPA router and perform a full-document navigation. */
  readonly hard?: boolean;
  /** Opt in to an external HTTP(S) destination. Defaults to scoped same-origin navigation. */
  readonly external?: boolean;
  /** Adapter-specific scroll behavior; false preserves the current position. */
  readonly scroll?: boolean | ScrollBehavior;
  readonly guard?: boolean | ((context: NavigationContext) => boolean | string | Promise<boolean | string>);
  readonly signal?: AbortSignal;
  readonly meta?: Readonly<Record<string, unknown>>;
}

/** A registered route access rule. */
export interface RouteRule {
  readonly pattern: string;
  readonly guard: RouteGuard;
  readonly fallback?: string;
}

/** Navigation lifecycle callback. */
export type NavigationHook = (context: NavigationContext) => boolean | void | Promise<boolean | void>;

/** Broadcast payloads are notifications, never authentication credentials or authorization proofs. */
export interface BroadcastMessage<T = unknown> {
  readonly type: string;
  readonly id: string;
  readonly senderId: string;
  readonly timestamp: number;
  readonly data?: T;
}

/** Read-only state exposed for diagnostics and UI integration. */
export interface NavigationSnapshot {
  readonly currentUrl: string;
  readonly history: readonly string[];
  readonly canGoBack: boolean;
  readonly disposed: boolean;
}
