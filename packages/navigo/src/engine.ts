import type {
  NavigationAdapter,
  NavigationContext,
  NavigationEngineOptions,
  NavigationHook,
  NavigationResult,
  NavigationSnapshot,
  NavigateOptions,
  RouteRule,
  StoragePort,
} from "./types.js";
import { appendQueryParams, matchRoutePattern, resolveSafeUrl } from "./url.js";
import { MemoryStorage } from "./storage.js";

type Evaluation<T> =
  | { readonly status: "resolved"; readonly value: T }
  | { readonly status: "cancelled" | "timeout" | "error" };

/**
 * Isolated navigation policy engine.
 *
 * It never reads browser globals or performs navigation implicitly. Each app
 * creates and disposes its own instance and supplies a platform router adapter.
 * Client guards are UX policy only: protected server resources must authorize
 * every request independently.
 */
export class NavigationEngine {
  private readonly origin: string;
  private readonly prefix: string;
  private readonly defaultRoute: string;
  private readonly maxHistoryEntries: number;
  private readonly maxRedirects: number;
  private readonly maxUrlLength: number;
  private readonly guardTimeoutMs: number;
  private readonly storage: StoragePort;
  private adapter: NavigationAdapter | undefined;
  private readonly rules = new Map<string, RouteRule>();
  private readonly beforeHooks = new Set<NavigationHook>();
  private readonly afterHooks = new Set<NavigationHook>();
  private history: string[] = [];
  private disposed = false;
  private activeNavigation: AbortController | null = null;
  private adapterUnsubscribe: (() => void) | null = null;
  private commitTail: Promise<void> = Promise.resolve();

  constructor(options: NavigationEngineOptions) {
    if (!options || typeof options.origin !== "string") {
      throw new TypeError("Navigo requires an absolute HTTP(S) origin.");
    }
    let parsedOrigin: URL;
    try { parsedOrigin = new URL(options.origin); }
    catch { throw new TypeError("Navigo origin must be a valid absolute URL."); }
    if (
      (parsedOrigin.protocol !== "https:" && parsedOrigin.protocol !== "http:") ||
      parsedOrigin.username ||
      parsedOrigin.password
    ) {
      throw new TypeError("Navigo origin must use HTTP(S) and must not contain credentials.");
    }

    this.origin = parsedOrigin.origin;
    this.prefix = options.storagePrefix ?? "navigo:";
    if (!this.prefix || this.prefix.length > 128) {
      throw new TypeError("Navigo storagePrefix must contain 1–128 characters.");
    }
    const defaultRoute = resolveSafeUrl(options.defaultRoute ?? "/", this.origin);
    if (!defaultRoute) throw new TypeError("Navigo defaultRoute must be a safe same-origin path.");
    this.defaultRoute = defaultRoute;
    this.maxHistoryEntries = Number.isSafeInteger(options.maxHistoryEntries) && (options.maxHistoryEntries ?? 0) > 0
      ? Math.min(options.maxHistoryEntries!, 500) : 50;
    this.maxRedirects = Number.isSafeInteger(options.maxRedirects) && (options.maxRedirects ?? 0) >= 0
      ? Math.min(options.maxRedirects!, 20) : 8;
    this.maxUrlLength = Number.isSafeInteger(options.maxUrlLength) && (options.maxUrlLength ?? 0) > 0
      ? Math.min(options.maxUrlLength!, 32_768) : 8_192;
    this.guardTimeoutMs = Number.isFinite(options.guardTimeoutMs) && (options.guardTimeoutMs ?? 0) > 0
      ? Math.min(options.guardTimeoutMs!, 60_000) : 10_000;
    this.storage = options.storage ?? new MemoryStorage();
    this.adapter = options.adapter;
    this.restoreHistory();
    this.bindAdapter();
    this.syncCurrentLocation();
  }

  /** Returns the configured origin. */
  getOrigin(): string { return this.origin; }

  /** Updates the platform adapter without discarding registered policies or history. */
  setAdapter(adapter?: NavigationAdapter | null): void {
    this.assertActive();
    this.adapterUnsubscribe?.();
    this.adapterUnsubscribe = null;
    this.adapter = adapter ?? undefined;
    this.bindAdapter();
    this.syncCurrentLocation();
  }

  /** Registers or replaces a route guard. Invalid patterns are rejected early. */
  registerRule(rule: RouteRule): void {
    this.assertActive();
    if (!rule || typeof rule.pattern !== "string" || !rule.pattern.trim() || typeof rule.guard !== "function") {
      throw new TypeError("A route rule requires a non-empty pattern and guard function.");
    }
    if (rule.pattern.includes("\\") || /[\u0000-\u001f\u007f]/.test(rule.pattern)) {
      throw new TypeError("Route patterns cannot contain control characters or backslashes.");
    }
    this.rules.set(rule.pattern, Object.freeze({ ...rule }));
  }

  /** Removes a route guard by its original pattern. */
  unregisterRule(pattern: string): boolean { this.assertActive(); return this.rules.delete(pattern); }

  /** Removes all registered route guards. */
  clearRules(): void { this.assertActive(); this.rules.clear(); }

  /** Registers a before-navigation hook and returns an idempotent unsubscribe function. */
  beforeEach(hook: NavigationHook): () => void {
    this.assertActive();
    if (typeof hook !== "function") throw new TypeError("Navigation hook must be a function.");
    this.beforeHooks.add(hook);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.beforeHooks.delete(hook);
    };
  }

  /** Registers an after-navigation hook and returns an idempotent unsubscribe function. */
  afterEach(hook: NavigationHook): () => void {
    this.assertActive();
    if (typeof hook !== "function") throw new TypeError("Navigation hook must be a function.");
    this.afterHooks.add(hook);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.afterHooks.delete(hook);
    };
  }

  /** Resolves a target against this engine's configured origin. */
  resolve(target: string | URL): string | null {
    if (typeof target === "string" && target.length > this.maxUrlLength) return null;
    if (target instanceof URL && target.href.length > this.maxUrlLength) return null;
    const resolved = resolveSafeUrl(target, this.origin);
    return resolved && resolved.length <= this.maxUrlLength ? resolved : null;
  }

  /**
   * Navigates through the configured adapter. Redirects are bounded and
   * revalidated; guard and hook failures fail closed.
   */
  async navigate(target: string | URL, options: NavigateOptions = {}): Promise<NavigationResult> {
    this.assertActive();
    const safeTarget = this.resolve(target);
    if (!safeTarget) return { ok: false, reason: "invalid-target" };

    let destination: string;
    try {
      destination = options.params ? appendQueryParams(safeTarget, options.params) : safeTarget;
    } catch (error) {
      return { ok: false, reason: "invalid-target", error };
    }
    if (destination.length > this.maxUrlLength || !this.resolve(destination)) {
      return { ok: false, reason: "invalid-target" };
    }
    if (options.signal?.aborted) return { ok: false, reason: "cancelled", url: destination };

    this.activeNavigation?.abort("Superseded by a newer navigation.");
    const controller = new AbortController();
    this.activeNavigation = controller;
    const forwardAbort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener("abort", forwardAbort, { once: true });

    const from = this.safeCurrentUrl();
    const redirectChain: string[] = [];
    const visited = new Set<string>([destination]);

    try {
      for (let redirects = 0; redirects <= this.maxRedirects; redirects++) {
        if (controller.signal.aborted) {
          return { ok: false, reason: "cancelled", url: destination, redirectChain };
        }

        const evaluation = await this.evaluateDestination(destination, from, options, controller);
        if (evaluation.status === "cancelled") {
          return { ok: false, reason: "cancelled", url: destination, redirectChain };
        }
        if (evaluation.status === "timeout") {
          return { ok: false, reason: "timeout", url: destination, redirectChain };
        }
        if (evaluation.status === "error") {
          return { ok: false, reason: "blocked", url: destination, redirectChain };
        }
        if (!evaluation.allowed) {
          return { ok: false, reason: "blocked", url: destination, redirectChain };
        }

        if (evaluation.redirectTo) {
          const next = this.resolve(evaluation.redirectTo);
          if (!next) return { ok: false, reason: "blocked", url: destination, redirectChain };
          if (visited.has(next) || redirects === this.maxRedirects) {
            return { ok: false, reason: "redirect-loop", url: destination, redirectChain: [...redirectChain, next] };
          }
          redirectChain.push(destination);
          visited.add(next);
          destination = next;
          continue;
        }

        if (!this.adapter) return { ok: false, reason: "adapter-unavailable", url: destination };
        const context: NavigationContext = {
          to: destination,
          from,
          signal: controller.signal,
          meta: options.meta,
        };
        const committed = await this.commitNavigation(destination, options, controller);
        if (committed.status === "cancelled") {
          return { ok: false, reason: "cancelled", url: destination, redirectChain };
        }
        if (committed.status === "error") {
          return { ok: false, reason: "adapter-error", url: destination, error: committed.error, redirectChain };
        }

        // The adapter has accepted the destination. Observer failures cannot
        // roll back a committed navigation and are therefore isolated.
        for (const hook of this.afterHooks) {
          try { await hook(context); } catch { /* observer only */ }
        }
        return {
          ok: true,
          url: destination,
          ...(redirectChain.length ? { redirectedFrom: [...redirectChain] } : {}),
        };
      }
      return { ok: false, reason: "redirect-loop", url: destination, redirectChain };
    } finally {
      options.signal?.removeEventListener("abort", forwardAbort);
      if (this.activeNavigation === controller) this.activeNavigation = null;
    }
  }

  /** Synchronizes the internal stack after a host router changes location externally. */
  syncCurrentLocation(url?: string): void {
    this.assertActive();
    const current = this.resolve(url ?? this.adapter?.getCurrentUrl() ?? "");
    if (!current) return;
    const previousIndex = this.history.lastIndexOf(current);
    if (previousIndex >= 0) this.history = this.history.slice(0, previousIndex + 1);
    else this.history.push(current);
    if (this.history.length > this.maxHistoryEntries) {
      this.history.splice(0, this.history.length - this.maxHistoryEntries);
    }
    this.persistHistory();
  }

  /** Returns a defensive copy of the bounded navigation history. */
  getHistory(): readonly string[] { return [...this.history]; }

  /** Whether an earlier in-app location is available. */
  canGoBack(): boolean { return this.history.length > 1; }

  /** Returns a read-only diagnostic snapshot. */
  getSnapshot(): NavigationSnapshot {
    return Object.freeze({
      currentUrl: this.safeCurrentUrl(),
      history: this.getHistory(),
      canGoBack: this.canGoBack(),
      disposed: this.disposed,
    });
  }

  /**
   * Navigates to the previous internal location. If no prior location exists,
   * the supplied safe fallback (or configured default route) is used.
   */
  async back(fallback?: string): Promise<NavigationResult> {
    this.assertActive();
    const previousHistory = [...this.history];
    let target = this.defaultRoute;
    if (this.history.length > 1) {
      this.history.pop();
      target = this.history[this.history.length - 1] ?? this.defaultRoute;
      this.persistHistory();
    } else if (fallback) {
      const safeFallback = this.resolve(fallback);
      if (safeFallback) target = safeFallback;
    }

    const result = await this.navigate(target, { replace: true });
    if (!result.ok && previousHistory.length) {
      this.history = previousHistory;
      this.persistHistory();
    }
    return result;
  }

  /** Clears history while retaining the current adapter location as its first entry. */
  clearHistory(): void {
    this.assertActive();
    this.history = [];
    this.seedCurrentLocation();
    this.persistHistory();
  }

  /** Clears transient state and prevents future calls. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activeNavigation?.abort("Navigation engine disposed.");
    this.activeNavigation = null;
    this.adapterUnsubscribe?.();
    this.adapterUnsubscribe = null;
    this.rules.clear();
    this.beforeHooks.clear();
    this.afterHooks.clear();
    this.history = [];
    this.adapter = undefined;
  }

  private async evaluateDestination(
    destination: string,
    from: string,
    options: NavigateOptions,
    controller: AbortController,
  ): Promise<{ allowed: boolean; redirectTo?: string; status?: "cancelled" | "timeout" | "error" }> {
    const run = <T>(operation: () => T | Promise<T>) =>
      this.runWithDeadline(operation, controller.signal);
    const context: NavigationContext = {
      to: destination,
      from,
      signal: controller.signal,
      meta: options.meta,
    };

    if (options.guard !== undefined) {
      const result = await run(() =>
        typeof options.guard === "boolean" ? options.guard : options.guard!(context),
      );
      if (result.status !== "resolved") return { allowed: false, status: result.status };
      if (result.value === false) return { allowed: false };
      if (typeof result.value === "string") return { allowed: true, redirectTo: result.value };
    }

    const matchingRules = [...this.rules.values()]
      .map((rule) => ({ rule, match: matchRoutePattern(rule.pattern, destination) }))
      .filter((entry) => entry.match.matches)
      .sort((a, b) => this.ruleSpecificity(b.rule.pattern) - this.ruleSpecificity(a.rule.pattern));

    for (const { rule, match } of matchingRules) {
      const ruleContext: NavigationContext = { ...context, params: match.params };
      const result = await run(() => rule.guard(ruleContext));
      if (result.status !== "resolved") return { allowed: false, status: result.status };
      if (result.value === false) {
        return { allowed: false, ...(rule.fallback ? { redirectTo: rule.fallback } : {}) };
      }
      if (typeof result.value === "string") return { allowed: true, redirectTo: result.value };
    }

    for (const hook of this.beforeHooks) {
      const result = await run(() => hook(context));
      if (result.status !== "resolved") return { allowed: false, status: result.status };
      if (result.value === false) return { allowed: false };
    }
    return { allowed: true };
  }

  private async commitNavigation(
    destination: string,
    options: NavigateOptions,
    controller: AbortController,
  ): Promise<{ status: "committed" } | { status: "cancelled" } | { status: "error"; error: unknown }> {
    const adapter = this.adapter;
    if (!adapter) return { status: "error", error: new Error("Navigation adapter is unavailable.") };

    const commit = this.commitTail.then(async () => {
      if (controller.signal.aborted || this.disposed) return { status: "cancelled" as const };
      try {
        await adapter.navigate(destination, {
          replace: options.replace === true,
          state: options.state,
          signal: controller.signal,
        });
      } catch (error) {
        if (controller.signal.aborted || this.disposed) return { status: "cancelled" as const };
        return { status: "error" as const, error };
      }
      // Once an adapter has committed, report success even if a later request
      // arrived while it was in flight. The following request is serialized.
      this.recordHistory(destination, options.replace === true);
      return { status: "committed" as const };
    });
    this.commitTail = commit.then(() => undefined, () => undefined);
    return commit;
  }

  private async runWithDeadline<T>(
    operation: () => T | Promise<T>,
    signal: AbortSignal,
  ): Promise<Evaluation<T>> {
    if (signal.aborted) return { status: "cancelled" };
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let abortHandler: (() => void) | undefined;
    const interrupted = new Promise<Evaluation<T>>((resolve) => {
      abortHandler = () => resolve({ status: "cancelled" });
      signal.addEventListener("abort", abortHandler, { once: true });
      timeoutId = setTimeout(() => resolve({ status: "timeout" }), this.guardTimeoutMs);
    });
    try {
      const work = Promise.resolve().then(operation).then<Evaluation<T>>(
        (value) => ({ status: "resolved", value }),
        () => ({ status: "error" }),
      );
      return await Promise.race([work, interrupted]);
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      if (abortHandler) signal.removeEventListener("abort", abortHandler);
    }
  }

  private ruleSpecificity(pattern: string): number {
    return pattern.split("/").reduce((score, segment) => {
      if (!segment || segment === "*" || segment === "**") return score;
      return score + (segment.startsWith(":") ? 2 : 4);
    }, pattern.length / 1000);
  }

  private safeCurrentUrl(): string {
    if (!this.adapter) return this.history.at(-1) ?? this.defaultRoute;
    try { return this.resolve(this.adapter.getCurrentUrl()) ?? this.history.at(-1) ?? this.defaultRoute; }
    catch { return this.history.at(-1) ?? this.defaultRoute; }
  }

  private restoreHistory(): void {
    try {
      const raw = this.storage.getItem(this.prefix + "history");
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.history = parsed
            .filter((item): item is string => typeof item === "string")
            .map((item) => this.resolve(item))
            .filter((item): item is string => item !== null)
            .slice(-this.maxHistoryEntries);
        }
      }
    } catch {
      this.history = [];
      try { this.storage.removeItem(this.prefix + "history"); } catch { /* optional storage */ }
    }
    if (this.history.length === 0) this.seedCurrentLocation();
  }

  private seedCurrentLocation(): void {
    if (!this.adapter) return;
    try {
      const current = this.resolve(this.adapter.getCurrentUrl());
      if (current) this.history = [current];
    } catch { /* adapter may not be mounted yet */ }
  }

  private bindAdapter(): void {
    try {
      this.adapterUnsubscribe = this.adapter?.subscribe?.((url) => {
        if (!this.disposed) this.syncCurrentLocation(url);
      }) ?? null;
    } catch {
      this.adapterUnsubscribe = null;
    }
  }

  private recordHistory(url: string, replace: boolean): void {
    if (replace && this.history.length) this.history[this.history.length - 1] = url;
    else if (this.history.at(-1) !== url) this.history.push(url);
    if (this.history.length > this.maxHistoryEntries) {
      this.history.splice(0, this.history.length - this.maxHistoryEntries);
    }
    this.persistHistory();
  }

  private persistHistory(): void {
    try { this.storage.setItem(this.prefix + "history", JSON.stringify(this.history)); }
    catch { /* navigation must not fail because optional history storage is unavailable */ }
  }

  private assertActive(): void {
    if (this.disposed) throw new Error("Navigo engine has been disposed.");
  }
}
