import type { NavigationAdapter, NavigationEngineOptions, NavigationHook, NavigationResult, NavigateOptions, RouteRule } from "./types.js";
/**
 * Isolated navigation policy engine with explicit adapters, fail-closed guards,
 * redirect-loop protection, cancellation, bounded history and disposal.
 *
 * Client guards are UX controls only. Protected data and APIs must authorize
 * every request independently on the server.
 */
export declare class NavigationEngine {
    private readonly origin;
    private readonly basePath;
    private readonly prefix;
    private readonly defaultRoute;
    private readonly maxHistoryEntries;
    private readonly maxRouteRules;
    private readonly maxUrlLength;
    private readonly maxRedirects;
    private readonly guardTimeoutMs;
    private readonly navigationTimeoutMs;
    private readonly storage;
    private adapter;
    private adapterUnsubscribe;
    private readonly rules;
    private readonly beforeHooks;
    private readonly afterHooks;
    private readonly history;
    private lastKnownUrl;
    private readonly listeners;
    private disposed;
    private activeNavigation;
    private readonly pendingInternalUrls;
    private commitTail;
    constructor(options: NavigationEngineOptions);
    /** Returns the canonical configured origin. */
    getOrigin(): string;
    /** Returns the normalized application mount path. */
    getBasePath(): string;
    /** Replaces the host adapter while retaining registered rules and history. */
    setAdapter(adapter?: NavigationAdapter): void;
    /** Registers or replaces a validated route guard. */
    registerRule(rule: RouteRule): void;
    /**
     * Registers route guards in the supplied evaluation order.
     * Registration is atomic: an invalid rule never leaves a partially updated
     * policy set behind.
     */
    registerRules(rules: readonly RouteRule[]): void;
    /** Removes a registered rule by its original pattern. */
    unregisterRule(pattern: string): boolean;
    /** Removes all registered route guards. */
    clearRules(): void;
    /** Registers a before-navigation hook and returns an idempotent unsubscribe. */
    beforeEach(hook: NavigationHook): () => void;
    /** Registers an after-navigation observer and returns an idempotent unsubscribe. */
    afterEach(hook: NavigationHook): () => void;
    /** Resolves a target to a safe same-origin path and applies basePath once. */
    resolve(target: string | URL): string | null;
    /**
     * Evaluates guards and hooks, following validated redirects up to maxRedirects.
     * Latest navigation wins. Guards receive an AbortSignal and have a hard timeout.
     */
    navigate(target: string | URL, options?: NavigateOptions): Promise<NavigationResult>;
    /** Navigates to the previous successful internal destination, or a safe fallback. */
    back(fallback?: string): Promise<NavigationResult>;
    /** Reports whether a previous successful internal destination is available. */
    canGoBack(): boolean;
    /** Returns a defensive copy of bounded navigation history. */
    getHistory(): readonly string[];
    /** Returns a diagnostic snapshot without exposing stored data or credentials. */
    getSnapshot(): Readonly<{
        currentUrl: string;
        history: readonly string[];
        canGoBack: boolean;
        disposed: boolean;
    }>;
    /** Reconciles a host-router location change into bounded internal history. */
    syncLocation(url: string): void;
    /** Subscribes to successful Navigo or adapter-originated location changes. */
    subscribe(listener: () => void): () => void;
    /** Clears history and removes its persisted snapshot. */
    clearHistory(): void;
    /** Aborts pending work and releases subscriptions, policies, hooks and adapter references. */
    dispose(): void;
    private evaluate;
    /**
     * Clones a bounded JSON-safe history state and rejects credential-bearing
     * fields before passing it to browser or framework history implementations.
     */
    private sanitizeNavigationState;
    /**
     * Removes one-time credentials from URLs before storing them in session
     * history or exposing them in navigation snapshots.
     */
    private sanitizeStoredUrl;
    private safeCurrentUrl;
    private commitNavigation;
    private pushHistory;
    private recordExternalLocation;
    private trimAndPersistHistory;
    private restoreHistory;
    private normalizeBasePath;
    private validatePrefix;
    private boundedInteger;
    private emitChange;
    private assertActive;
}
//# sourceMappingURL=engine.d.ts.map