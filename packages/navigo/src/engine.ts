import type {
  NavigationAdapter, NavigationContext, NavigationEngineOptions,
  NavigationHook, NavigationResult, NavigateOptions, RouteRule, StoragePort,
} from "./types.js";
import { appendQueryParams, matchRoutePattern, resolveNavigationTarget, resolveSafeUrl, validateRoutePattern } from "./url.js";
import { MemoryStorage } from "./storage.js";

function isSafeHistoryState(state: Readonly<Record<string, unknown>>): boolean {
  if (!state || typeof state !== "object" || Array.isArray(state)) return false;
  try {
    const serialized = JSON.stringify(state);
    return typeof serialized === "string" && serialized.length <= 16_384;
  } catch {
    return false;
  }
}

function isExternalNavigation(target: string, origin: string): boolean {
  return resolveNavigationTarget(target, origin)?.external === true;
}

/**
 * Isolated navigation policy engine with explicit adapters, fail-closed guards,
 * redirect-loop protection, cancellation, bounded history and disposal.
 *
 * Client guards are UX controls only. Protected data and APIs must authorize
 * every request independently on the server.
 */
export class NavigationEngine {
  private readonly origin: string;
  private readonly basePath: string;
  private readonly prefix: string;
  private readonly defaultRoute: string;
  private readonly maxHistoryEntries: number;
  private readonly maxRouteRules: number;
  private readonly maxUrlLength: number;
  private readonly maxRedirects: number;
  private readonly guardTimeoutMs: number;
  private readonly navigationTimeoutMs: number;
  private readonly storage: StoragePort;
  private adapter: NavigationAdapter | undefined;
  private adapterUnsubscribe: (() => void) | undefined;
  private readonly rules = new Map<string, RouteRule>();
  private readonly beforeHooks = new Set<NavigationHook>();
  private readonly afterHooks = new Set<NavigationHook>();
  private readonly history: string[] = [];
  private readonly forwardHistory: string[] = [];
  private lastKnownUrl: string;
  private readonly listeners = new Set<() => void>();
  private disposed = false;
  private activeNavigation: AbortController | null = null;
  private readonly pendingInternalUrls = new Set<string>();
  private commitTail: Promise<void> = Promise.resolve();

  constructor(options: NavigationEngineOptions) {
    if (!options || typeof options.origin !== "string") {
      throw new TypeError("Navigo requires an HTTP or HTTPS origin.");
    }
    const parsedOrigin = new URL(options.origin);
    if (
      (parsedOrigin.protocol !== "https:" && parsedOrigin.protocol !== "http:") ||
      parsedOrigin.username || parsedOrigin.password ||
      parsedOrigin.pathname !== "/" || parsedOrigin.search || parsedOrigin.hash
    ) {
      throw new TypeError("Navigo origin must be a credential-free HTTP(S) origin without path, query or fragment.");
    }

    this.origin = parsedOrigin.origin;
    this.basePath = this.normalizeBasePath(options.basePath ?? "/");
    this.prefix = this.validatePrefix(options.storagePrefix ?? "navigo:");
    this.maxHistoryEntries = this.boundedInteger(options.maxHistoryEntries, 50, 1, 500);
    this.maxRouteRules = this.boundedInteger(options.maxRouteRules, 512, 1, 5000);
    this.maxUrlLength = this.boundedInteger(options.maxUrlLength, 8192, 256, 32768);
    this.maxRedirects = this.boundedInteger(options.maxRedirects, 8, 0, 32);
    this.guardTimeoutMs = this.boundedInteger(options.guardTimeoutMs, 10000, 1, 120000);
    this.navigationTimeoutMs = this.boundedInteger(options.navigationTimeoutMs, 30000, 1, 120000);
    this.storage = options.storage ?? new MemoryStorage();

    const defaultRoute = this.resolve(options.defaultRoute ?? "/");
    if (!defaultRoute) throw new TypeError("Navigo defaultRoute must be a safe same-origin path.");
    this.defaultRoute = defaultRoute;
    this.lastKnownUrl = this.sanitizeStoredUrl(defaultRoute) ?? defaultRoute;
    this.restoreHistory();
    this.setAdapter(options.adapter);
  }

  /** Returns the canonical configured origin. */
  getOrigin(): string { this.assertActive(); return this.origin; }

  /** Returns the normalized application mount path. */
  getBasePath(): string { this.assertActive(); return this.basePath; }

  /** Replaces the host adapter while retaining registered rules and history. */
  setAdapter(adapter?: NavigationAdapter): void {
    this.assertActive();
    if (adapter && (
      typeof adapter.getCurrentUrl !== "function" ||
      typeof adapter.navigate !== "function" ||
      (adapter.subscribe !== undefined && typeof adapter.subscribe !== "function") ||
      (adapter.refresh !== undefined && typeof adapter.refresh !== "function") ||
      (adapter.hardRefresh !== undefined && typeof adapter.hardRefresh !== "function") ||
      (adapter.back !== undefined && typeof adapter.back !== "function") ||
      (adapter.forward !== undefined && typeof adapter.forward !== "function") ||
      (adapter.pushState !== undefined && typeof adapter.pushState !== "function") ||
      (adapter.replaceState !== undefined && typeof adapter.replaceState !== "function") ||
      (adapter.prefetch !== undefined && typeof adapter.prefetch !== "function") ||
      (adapter.dispose !== undefined && typeof adapter.dispose !== "function")
    )) throw new TypeError("Navigo adapter must provide valid getCurrentUrl, navigate and optional lifecycle functions.");

    // Prepare the new subscription before disturbing the active adapter. A
    // broken subscribe implementation must not leave the engine half-switched.
    let nextUnsubscribe: (() => void) | undefined;
    if (adapter?.subscribe) {
      const cleanup = adapter.subscribe((url) => this.recordExternalLocation(url));
      if (cleanup !== undefined && typeof cleanup !== "function") {
        throw new TypeError("Navigo adapter subscribe must return a cleanup function.");
      }
      nextUnsubscribe = cleanup;
    }

    this.activeNavigation?.abort("Navigation adapter was replaced.");
    const previousAdapter = this.adapter;
    try { this.adapterUnsubscribe?.(); } catch { /* adapter cleanup is best-effort */ }
    if (previousAdapter && previousAdapter !== adapter) {
      try { previousAdapter.dispose?.(); } catch { /* adapter disposal is best-effort */ }
    }
    this.adapter = adapter;
    this.adapterUnsubscribe = nextUnsubscribe;
    if (adapter) this.recordExternalLocation(this.safeCurrentUrl());
  }

  /** Registers or replaces a validated route guard. */
  registerRule(rule: RouteRule): void {
    this.assertActive();
    if (!rule || typeof rule.guard !== "function") {
      throw new TypeError("A route rule requires a safe absolute path pattern and guard function.");
    }
    validateRoutePattern(rule.pattern);
    if (!this.rules.has(rule.pattern) && this.rules.size >= this.maxRouteRules) {
      throw new RangeError("Navigo route rule limit reached.");
    }
    if (rule.fallback !== undefined && !this.resolve(rule.fallback)) {
      throw new TypeError("A route rule fallback must be a safe same-origin path.");
    }
    this.rules.set(rule.pattern, Object.freeze({
      pattern: rule.pattern,
      guard: rule.guard,
      ...(rule.fallback !== undefined ? { fallback: rule.fallback } : {}),
    }));
  }

  /**
   * Registers route guards in the supplied evaluation order.
   * Registration is atomic: an invalid rule never leaves a partially updated
   * policy set behind.
   */
  registerRules(rules: readonly RouteRule[]): void {
    this.assertActive();
    if (!Array.isArray(rules)) throw new TypeError("Navigo rules must be supplied as an array.");
    const previous = new Map(this.rules);
    try {
      for (const rule of rules) this.registerRule(rule);
    } catch (error) {
      this.rules.clear();
      for (const [pattern, rule] of previous) this.rules.set(pattern, rule);
      throw error;
    }
  }

  /** Removes a registered rule by its original pattern. */
  unregisterRule(pattern: string): boolean { this.assertActive(); return this.rules.delete(pattern); }

  /** Removes all registered route guards. */
  clearRules(): void { this.assertActive(); this.rules.clear(); }

  /** Registers a before-navigation hook and returns an idempotent unsubscribe. */
  beforeEach(hook: NavigationHook): () => void {
    this.assertActive();
    if (typeof hook !== "function") throw new TypeError("Navigation hook must be a function.");
    this.beforeHooks.add(hook);
    let active = true;
    return () => { if (active) { active = false; this.beforeHooks.delete(hook); } };
  }

  /** Registers an after-navigation observer and returns an idempotent unsubscribe. */
  afterEach(hook: NavigationHook): () => void {
    this.assertActive();
    if (typeof hook !== "function") throw new TypeError("Navigation hook must be a function.");
    this.afterHooks.add(hook);
    let active = true;
    return () => { if (active) { active = false; this.afterHooks.delete(hook); } };
  }

  /** Resolves internal routes only and applies basePath once. */
  resolve(target: string | URL): string | null {
    const resolved = resolveSafeUrl(target, this.origin, this.maxUrlLength);
    if (!resolved || resolved.length > this.maxUrlLength) return null;
    if (this.basePath === "/") return resolved;
    try {
      const url = new URL(resolved, this.origin);
      if (url.pathname === this.basePath || url.pathname.startsWith(this.basePath + "/")) return resolved;
      const result = this.basePath + (url.pathname === "/" ? "" : url.pathname) + url.search + url.hash;
      return result.length <= this.maxUrlLength ? result : null;
    } catch { return null; }
  }

  /**
   * Resolves any safe HTTP(S) destination. Internal URLs receive basePath;
   * external URLs remain absolute and are dispatched as full-document navigation.
   */
  resolveTarget(target: string | URL): { readonly url: string; readonly external: boolean } | null {
    const resolved = resolveNavigationTarget(target, this.origin, this.maxUrlLength);
    if (!resolved) return null;
    if (resolved.external) return resolved;
    const internal = this.resolve(resolved.url);
    return internal ? Object.freeze({ url: internal, external: false }) : null;
  }

  /**
   * Evaluates guards and hooks, following validated redirects up to maxRedirects.
   * Latest navigation wins. Guards receive an AbortSignal and have a hard timeout.
   */
  async navigate(target: string | URL, options: NavigateOptions = {}): Promise<NavigationResult> {
    this.assertActive();
    const resolvedInitial = this.resolveTarget(target);
    if (!resolvedInitial || (resolvedInitial.external && options.external !== true)) {
      return { ok: false, reason: "invalid-target" };
    }
    let initial = resolvedInitial.url;
    if (options.params) {
      if (resolvedInitial.external) return { ok: false, reason: "invalid-target" };
      try {
        initial = appendQueryParams(initial, options.params, this.maxUrlLength);
      } catch {
        return { ok: false, reason: "invalid-target" };
      }
    }
    if (initial.length > this.maxUrlLength) return { ok: false, reason: "invalid-target" };

    const navigationStateResult = this.sanitizeNavigationState(options.state);
    if (navigationStateResult === null) return { ok: false, reason: "invalid-target" };
    const navigationState = navigationStateResult;
    const from = this.adapter ? this.safeCurrentUrl() : this.defaultRoute;
    const controller = new AbortController();
    this.activeNavigation?.abort("Superseded by a newer navigation.");
    this.activeNavigation = controller;
    const abortFromCaller = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) abortFromCaller();
    else options.signal?.addEventListener("abort", abortFromCaller, { once: true });

    const redirectChain: string[] = [];
    let destination = initial;
    try {
      while (true) {
        if (controller.signal.aborted) return { ok: false, reason: "cancelled", url: destination, redirectChain };
        if (redirectChain.includes(destination)) {
          return { ok: false, reason: "redirect-loop", url: destination, redirectChain };
        }

        const destinationInfo = resolveNavigationTarget(destination, this.origin, this.maxUrlLength);
        if (!destinationInfo || (destinationInfo.external && options.external !== true)) {
          return { ok: false, reason: "invalid-target", url: destination, redirectChain };
        }
        const routePath = destinationInfo.external
          ? null
          : (() => {
              const pathname = new URL(destinationInfo.url, this.origin).pathname;
              return this.basePath === "/" ? pathname :
                pathname === this.basePath ? "/" :
                pathname.startsWith(this.basePath + "/") ? pathname.slice(this.basePath.length) : pathname;
            })();
        const baseContext: Omit<NavigationContext, "params"> = {
          to: destination, from, signal: controller.signal, meta: options.meta,
        };
        let redirect: string | null = null;

        if (options.guard !== undefined) {
          const result = await this.evaluate(() =>
            typeof options.guard === "boolean" ? options.guard : options.guard!(baseContext as NavigationContext),
          controller.signal);
          if (result.kind === "timeout") {
            controller.abort("Navigation policy timed out.");
            return { ok: false, reason: "timeout", url: destination, redirectChain };
          }
          if (result.kind === "cancelled") return { ok: false, reason: "cancelled", url: destination, redirectChain };
          if (result.kind === "error") return { ok: false, reason: "blocked", url: destination, error: result.error, redirectChain };
          if (typeof result.value === "string") redirect = result.value;
          else if (result.value !== true) return { ok: false, reason: "blocked", url: destination, redirectChain };
        }

        if (!redirect && routePath !== null) {
          for (const rule of [...this.rules.values()]) {
            const match = matchRoutePattern(rule.pattern, routePath);
            if (!match.matches) continue;
            const context: NavigationContext = { ...baseContext, params: match.params };
            const result = await this.evaluate(() => rule.guard(context), controller.signal);
            if (result.kind === "timeout") {
            controller.abort("Navigation policy timed out.");
            return { ok: false, reason: "timeout", url: destination, redirectChain };
          }
            if (result.kind === "cancelled") return { ok: false, reason: "cancelled", url: destination, redirectChain };
            if (result.kind === "error") return { ok: false, reason: "blocked", url: destination, error: result.error, redirectChain };
            if (result.value !== true) {
              if (typeof result.value === "string") redirect = result.value;
              else if (rule.fallback) redirect = rule.fallback;
              else return { ok: false, reason: "blocked", url: destination, redirectChain };
              break;
            }
          }
        }

        if (controller.signal.aborted) return { ok: false, reason: "cancelled", url: destination, redirectChain };
        if (redirect) {
          if (redirectChain.length >= this.maxRedirects) {
            return { ok: false, reason: "redirect-loop", url: destination, redirectChain };
          }
          const safeRedirect = this.resolve(redirect);
          if (!safeRedirect) return { ok: false, reason: "invalid-target", url: destination, redirectChain };
          redirectChain.push(destination);
          destination = safeRedirect;
          continue;
        }

        const context: NavigationContext = { ...baseContext };
        for (const hook of [...this.beforeHooks]) {
          const result = await this.evaluate(() => hook(context), controller.signal);
          if (result.kind === "timeout") {
            controller.abort("Navigation policy timed out.");
            return { ok: false, reason: "timeout", url: destination, redirectChain };
          }
          if (result.kind === "cancelled") return { ok: false, reason: "cancelled", url: destination, redirectChain };
          if (result.kind === "error") return { ok: false, reason: "blocked", url: destination, error: result.error, redirectChain };
          if (result.value === false) return { ok: false, reason: "blocked", url: destination, redirectChain };
        }

        if (controller.signal.aborted) return { ok: false, reason: "cancelled", url: destination, redirectChain };
        if (!this.adapter) return { ok: false, reason: "adapter-unavailable", url: destination, redirectChain };
        const committed = await this.commitNavigation(destination, { ...options, state: navigationState }, controller);
        if (committed.kind === "timeout") {
          controller.abort("Navigation adapter timed out.");
          return { ok: false, reason: "timeout", url: destination, redirectChain };
        }
        if (committed.kind === "cancelled") {
          return { ok: false, reason: "cancelled", url: destination, redirectChain };
        }
        if (committed.kind === "error") {
          return { ok: false, reason: "adapter-error", url: destination, error: committed.error, redirectChain };
        }
        // After hooks are observers, not part of the navigation commit.
        // Run them without holding up the successful navigation result.
        for (const hook of [...this.afterHooks]) {
          try {
            const observation = hook(context);
            if (observation && typeof (observation as Promise<unknown>).then === "function") {
              void Promise.resolve(observation).catch(() => {});
            }
          } catch {
            // Observer errors cannot undo a committed navigation.
          }
        }
        this.emitChange();
        return {
          ok: true,
          url: destination,
          ...(destinationInfo.external ? { external: true } : {}),
          ...(redirectChain.length ? { redirectedFrom: [...redirectChain] } : {}),
        };
      }
    } finally {
      options.signal?.removeEventListener("abort", abortFromCaller);
      if (this.activeNavigation === controller) this.activeNavigation = null;
    }
  }

  /**
   * Adds a transient same-document history entry. Only the current validated
   * route is accepted; route changes must use navigate() so route guards run.
   */
  async pushState(
    state: Readonly<Record<string, unknown>>,
    target?: string | URL,
  ): Promise<boolean> {
    this.assertActive();
    if (!isSafeHistoryState(state)) return false;
    const current = this.safeCurrentUrl();
    const destination = target === undefined ? current : this.resolve(target);
    if (!destination || destination !== current) return false;
    if (!this.adapter?.pushState) return false;
    try {
      await this.adapter.pushState(destination, state);
      this.emitChange();
      return true;
    } catch {
      return false;
    }
  }

  /** Replaces transient same-document history state without a route transition. */
  async replaceState(
    state: Readonly<Record<string, unknown>>,
    target?: string | URL,
  ): Promise<boolean> {
    this.assertActive();
    if (!isSafeHistoryState(state)) return false;
    const current = this.safeCurrentUrl();
    const destination = target === undefined ? current : this.resolve(target);
    if (!destination || destination !== current) return false;
    if (!this.adapter?.replaceState) return false;
    try {
      await this.adapter.replaceState(destination, state);
      this.emitChange();
      return true;
    } catch {
      return false;
    }
  }

  /** Performs a native history back action for a transient state entry. */
  async historyBack(): Promise<boolean> {
    this.assertActive();
    if (!this.adapter?.back) return false;
    try {
      await this.adapter.back();
      return true;
    } catch {
      return false;
    }
  }

  /** Performs a native history forward action for a transient state entry. */
  async historyForward(): Promise<boolean> {
    this.assertActive();
    if (!this.adapter?.forward) return false;
    try {
      await this.adapter.forward();
      return true;
    } catch {
      return false;
    }
  }

  /** Refreshes the current host route through the registered router adapter. */
  async refresh(): Promise<boolean> {
    this.assertActive();
    if (!this.adapter?.refresh) return false;
    try {
      await this.adapter.refresh();
      return true;
    } catch {
      return false;
    }
  }

  /** Performs a full-document refresh through the active host adapter. */
  async hardRefresh(): Promise<boolean> {
    this.assertActive();
    if (!this.adapter?.hardRefresh) return false;
    try {
      await this.adapter.hardRefresh();
      return true;
    } catch {
      return false;
    }
  }

  /** Prefetches a validated same-origin route through the registered adapter. */
  prefetch(target: string | URL): boolean {
    this.assertActive();
    const destination = this.resolve(target);
    if (!destination || !this.adapter?.prefetch) return false;
    try {
      void Promise.resolve(this.adapter.prefetch(destination)).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  /** Navigates to the previous successful internal destination through route guards. */
  async back(fallback?: string): Promise<NavigationResult> {
    this.assertActive();
    if (this.history.length > 1) {
      const previous = this.history[this.history.length - 2];
      const current = this.history[this.history.length - 1];
      if (!previous || !current) return { ok: false, reason: "blocked" };
      const result = await this.navigate(previous, {
        replace: true,
        meta: { __navigoHistoryAction: "back" },
      });
      if (result.ok) this.forwardHistory.unshift(current);
      return result;
    }
    if (fallback) return this.navigate(fallback, { replace: true });
    return { ok: false, reason: "blocked" };
  }

  /** Navigates forward through the in-app history snapshot, rechecking route guards. */
  async forward(): Promise<NavigationResult> {
    this.assertActive();
    const next = this.forwardHistory[0];
    if (!next) return { ok: false, reason: "blocked" };
    const result = await this.navigate(next, {
      meta: { __navigoHistoryAction: "forward" },
    });
    if (result.ok && this.forwardHistory[0] === next) this.forwardHistory.shift();
    return result;
  }

  /** Reports whether a previous successful internal destination is available. */
  canGoBack(): boolean { this.assertActive(); return this.history.length > 1; }

  /** Returns a defensive copy of bounded navigation history. */
  getHistory(): readonly string[] { this.assertActive(); return [...this.history]; }

  /** Returns a diagnostic snapshot without exposing stored data or credentials. */
  getSnapshot(): Readonly<{ currentUrl: string; history: readonly string[]; canGoBack: boolean; disposed: boolean }> {
    return Object.freeze({
      currentUrl: this.disposed ? this.lastKnownUrl : this.adapter ? this.safeCurrentUrl() : this.history.at(-1) ?? this.defaultRoute,
      history: Object.freeze([...this.history]),
      canGoBack: !this.disposed && this.history.length > 1,
      disposed: this.disposed,
    });
  }

  /** Reconciles a host-router location change into bounded internal history. */
  syncLocation(url: string): void {
    this.assertActive();
    this.recordExternalLocation(url);
  }

  /** Subscribes to successful Navigo or adapter-originated location changes. */
  subscribe(listener: () => void): () => void {
    this.assertActive();
    if (typeof listener !== "function") throw new TypeError("Navigation listener must be a function.");
    this.listeners.add(listener);
    let active = true;
    return () => { if (active) { active = false; this.listeners.delete(listener); } };
  }

  /** Clears history and removes its persisted snapshot. */
  clearHistory(): void {
    this.assertActive();
    this.history.length = 0;
    this.forwardHistory.length = 0;
    try { this.storage.removeItem(this.prefix + "history"); } catch { /* optional storage */ }
    this.emitChange();
  }

  /** Aborts pending work and releases subscriptions, policies, hooks and adapter references. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activeNavigation?.abort("Navigation engine disposed.");
    this.activeNavigation = null;
    try { this.adapterUnsubscribe?.(); } catch { /* adapter cleanup is best-effort */ }
    this.adapterUnsubscribe = undefined;
    try { this.adapter?.dispose?.(); } catch { /* adapter disposal is best-effort */ }
    this.rules.clear();
    this.beforeHooks.clear();
    this.afterHooks.clear();
    this.listeners.clear();
    this.history.length = 0;
    this.forwardHistory.length = 0;
    this.adapter = undefined;
  }

  private async evaluate<T>(
    task: () => T | Promise<T>,
    signal: AbortSignal,
  ): Promise<{ kind: "value"; value: T } | { kind: "error"; error: unknown } | { kind: "cancelled" } | { kind: "timeout" }> {
    if (signal.aborted) return { kind: "cancelled" };
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: { kind: "value"; value: T } | { kind: "error"; error: unknown } | { kind: "cancelled" } | { kind: "timeout" }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        resolve(result);
      };
      const onAbort = () => finish({ kind: "cancelled" });
      const timer = setTimeout(() => finish({ kind: "timeout" }), this.guardTimeoutMs);
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        Promise.resolve(task()).then(
          value => finish({ kind: "value", value }),
          error => finish({ kind: "error", error }),
        );
      } catch (error) {
        finish({ kind: "error", error });
      }
    });
  }

  /**
   * Clones a bounded JSON-safe history state and rejects credential-bearing
   * fields before passing it to browser or framework history implementations.
   */
  private sanitizeNavigationState(
    state: Readonly<Record<string, unknown>> | undefined,
  ): Readonly<Record<string, unknown>> | undefined | null {
    if (state === undefined) return undefined;
    const sensitiveKey = /password|passphrase|secret|token|authorization|cookie|credential|session|api[-_]?key|private[-_]?key|signing[-_]?key|^auth(?:entication)?$|^pin$|^otp$/i;
    const sensitiveValue = /(?:access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|client[_-]?secret|password|passphrase|authorization|bearer)\s*[:=]|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i;
    const visit = (value: unknown, depth: number): boolean => {
      if (depth > 6) return false;
      if (value === null || typeof value === "boolean") return true;
      if (typeof value === "number") return Number.isFinite(value);
      if (typeof value === "string") return value.length <= 4096 && !sensitiveValue.test(value);
      if (Array.isArray(value)) return value.length <= 100 && value.every(item => visit(item, depth + 1));
      if (typeof value !== "object") return false;
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) return false;
      const entries = Object.entries(value);
      return entries.length <= 100 && entries.every(([key, item]) =>
        key.length > 0 && key.length <= 128 &&
        !["__proto__", "prototype", "constructor"].includes(key) &&
        !sensitiveKey.test(key) && !/[\u0000-\u001f\u007f]/.test(key) &&
        visit(item, depth + 1)
      );
    };
    try {
      if (!state || typeof state !== "object" || Array.isArray(state) || !visit(state, 0)) return null;
      const serialized = JSON.stringify(state);
      if (!serialized || serialized.length > 16 * 1024) return null;
      const cloned: unknown = JSON.parse(serialized);
      return cloned && typeof cloned === "object" && !Array.isArray(cloned)
        ? cloned as Readonly<Record<string, unknown>>
        : null;
    } catch {
      return null;
    }
  }

  /**
   * Removes one-time credentials from URLs before storing them in session
   * history or exposing them in navigation snapshots.
   */
  private sanitizeStoredUrl(target: string): string | null {
    const safe = this.resolve(target);
    if (!safe) return null;
    try {
      const url = new URL(safe, this.origin);
      const sensitive = /(?:token|secret|password|passwd|authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|otp|one[_-]?time[_-]?code|api[_-]?key|client[_-]?secret|session|state|signature|credential|^code$|^pin$)/i;
      for (const key of [...url.searchParams.keys()]) {
        if (sensitive.test(key)) url.searchParams.delete(key);
      }
      if (url.hash.includes("=")) {
        const fragment = url.hash.slice(1);
        const separator = fragment.indexOf("?");
        const params = new URLSearchParams(separator >= 0 ? fragment.slice(separator + 1) : fragment);
        let changed = false;
        for (const key of [...params.keys()]) {
          if (sensitive.test(key)) { params.delete(key); changed = true; }
        }
        if (changed) {
          const prefix = separator >= 0 ? fragment.slice(0, separator) : "";
          const remaining = params.toString();
          url.hash = prefix ? `${prefix}${remaining ? `?${remaining}` : ""}` : remaining;
        }
      }
      return url.pathname + url.search + url.hash;
    } catch {
      return null;
    }
  }

  private safeCurrentUrl(): string {
    try { return this.adapter ? this.sanitizeStoredUrl(this.adapter.getCurrentUrl()) ?? this.defaultRoute : this.lastKnownUrl ?? this.defaultRoute; }
    catch { return this.defaultRoute; }
  }

  private async commitNavigation(
    destination: string,
    options: NavigateOptions,
    controller: AbortController,
  ): Promise<
    { kind: "committed" } |
    { kind: "cancelled" } |
    { kind: "timeout" } |
    { kind: "error"; error: unknown }
  > {
    const adapter = this.adapter;
    if (!adapter) return { kind: "error", error: new Error("Navigation adapter is unavailable.") };

    const task = this.commitTail.then(async () => {
      if (controller.signal.aborted || this.disposed || this.adapter !== adapter) {
        return { kind: "cancelled" as const };
      }
      const pendingUrl = this.sanitizeStoredUrl(destination) ?? destination;
      this.pendingInternalUrls.add(destination);
      this.pendingInternalUrls.add(pendingUrl);
      try {
        const outcome = await new Promise<
          { kind: "committed" } | { kind: "cancelled" } | { kind: "timeout" } | { kind: "error"; error: unknown }
        >((resolve) => {
          let settled = false;
          const finish = (
            result: { kind: "committed" } | { kind: "cancelled" } | { kind: "timeout" } | { kind: "error"; error: unknown }
          ) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            controller.signal.removeEventListener("abort", onAbort);
            resolve(result);
          };
          const onAbort = () => finish({ kind: "cancelled" });
          const timer = setTimeout(() => {
            finish({ kind: "timeout" });
            controller.abort("Navigation adapter timed out.");
          }, this.navigationTimeoutMs);
          controller.signal.addEventListener("abort", onAbort, { once: true });

          try {
            Promise.resolve(adapter.navigate(destination, {
              replace: options.replace === true,
              state: options.state,
              signal: controller.signal,
              scroll: options.scroll ?? true,
              hard: options.hard === true || isExternalNavigation(destination, this.origin),
              external: options.external === true,
            })).then(
              () => finish({ kind: "committed" }),
              error => finish(
                controller.signal.aborted || this.disposed
                  ? { kind: "cancelled" }
                  : { kind: "error", error }
              ),
            );
          } catch (error) {
            finish({ kind: "error", error });
          }
        });

        if (outcome.kind === "committed") {
          if (!isExternalNavigation(destination, this.origin)) {
            this.pushHistory(
              destination,
              options.replace === true,
              options.meta?.__navigoHistoryAction === "back" || options.meta?.__navigoHistoryAction === "forward",
            );
          }
        }
        return outcome;
      } finally {
        this.pendingInternalUrls.delete(destination);
        this.pendingInternalUrls.delete(pendingUrl);
      }
    });
    // A hung or aborted adapter cannot permanently block later navigations:
    // commitNavigation races adapter work against abort and a hard timeout.
    this.commitTail = task.then(() => undefined, () => undefined);
    return task;
  }

  private pushHistory(rawUrl: string, replace: boolean, historyTraversal = false): void {
    const url = this.sanitizeStoredUrl(rawUrl);
    if (!url) return;
    this.lastKnownUrl = url;
    if (!replace && !historyTraversal) this.forwardHistory.length = 0;
    if (replace && this.history.length) {
      // A host router can report the destination while a replace transition is
      // settling. If that destination already exists earlier in our stack,
      // truncate forward entries instead of replacing the last entry with a
      // duplicate. This preserves browser-like replace semantics under either
      // synchronous or delayed adapter notifications.
      const existingIndex = this.history.lastIndexOf(url);
      const lastIndex = this.history.length - 1;
      if (existingIndex >= 0 && existingIndex < lastIndex) {
        this.history.splice(existingIndex + 1);
      } else if (this.history[lastIndex] !== url) {
        this.history[lastIndex] = url;
      }
    } else if (this.history.at(-1) !== url) {
      this.history.push(url);
    }
    this.trimAndPersistHistory();
  }

  private recordExternalLocation(rawUrl: string): void {
    if (this.disposed || !rawUrl) return;
    const url = this.sanitizeStoredUrl(rawUrl);
    if (!url || this.pendingInternalUrls.has(rawUrl) || this.pendingInternalUrls.has(url)) return;
    this.lastKnownUrl = url;
    const previousIndex = this.history.lastIndexOf(url);
    if (previousIndex >= 0 && previousIndex < this.history.length - 1) {
      this.forwardHistory.splice(0, this.forwardHistory.length, ...this.history.slice(previousIndex + 1));
      this.history.splice(previousIndex + 1);
    } else if (this.history.at(-1) !== url) {
      this.forwardHistory.length = 0;
      this.history.push(url);
    }
    this.trimAndPersistHistory();
    this.emitChange();
  }

  private trimAndPersistHistory(): void {
    if (this.history.length > this.maxHistoryEntries) {
      this.history.splice(0, this.history.length - this.maxHistoryEntries);
    }
    try { this.storage.setItem(this.prefix + "history", JSON.stringify(this.history)); }
    catch { /* history persistence is optional and must never block navigation */ }
  }

  private restoreHistory(): void {
    try {
      const raw = this.storage.getItem(this.prefix + "history");
      if (!raw || raw.length > 128_000) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const safe = parsed.slice(-this.maxHistoryEntries)
        .filter((entry): entry is string => typeof entry === "string")
        .map(entry => this.sanitizeStoredUrl(entry))
        .filter((entry): entry is string => entry !== null);
      this.history.push(...safe);
    } catch {
      try { this.storage.removeItem(this.prefix + "history"); } catch { /* best-effort */ }
    }
  }

  private normalizeBasePath(value: string): string {
    if (typeof value !== "string" || value.length > 512 ||
        !value.startsWith("/") || value.startsWith("//") ||
        /[\u0000-\u001f\u007f?#]/.test(value) || value.includes("\\") ||
        value.split("/").some(segment => segment === "." || segment === ".." || /%2e/i.test(segment))) {
      throw new TypeError("Navigo basePath must be a safe absolute pathname.");
    }
    const path = "/" + value.split("/").filter(Boolean).join("/");
    if (path === "/") return "/";
    const safe = resolveSafeUrl(path, this.origin);
    if (!safe || safe.includes("?") || safe.includes("#")) throw new TypeError("Navigo basePath is invalid.");
    return safe.replace(/\/$/, "");
  }

  private validatePrefix(value: string): string {
    if (typeof value !== "string" || !value.trim() || value.length > 128 ||
        /[\u0000-\u001f\u007f]/.test(value)) {
      throw new TypeError("Navigo storagePrefix must be non-empty and at most 128 characters.");
    }
    return value;
  }

  private boundedInteger(value: number | undefined, fallback: number, min: number, max: number): number {
    if (value === undefined) return fallback;
    if (!Number.isSafeInteger(value) || value < min) throw new RangeError("Navigo limits must be positive safe integers.");
    return Math.min(value, max);
  }

  private emitChange(): void {
    for (const listener of [...this.listeners]) {
      try { listener(); } catch { /* one observer cannot block others */ }
    }
  }

  private assertActive(): void {
    if (this.disposed) throw new Error("Navigo engine has been disposed.");
  }
}
