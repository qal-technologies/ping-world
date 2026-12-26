import type { NavigationAdapter, NavigationContext, NavigationEngineOptions, NavigationHook, NavigationResult, NavigateOptions, RouteRule, StoragePort } from "./types.js";
import { appendQueryParams, matchRoutePattern, resolveSafeUrl } from "./url.js";
import { MemoryStorage } from "./storage.js";

/**
 * Isolated navigation policy engine. It has no framework or global-router
 * dependency; each app/request creates and disposes its own instance.
 */
export class NavigationEngine {
  private readonly origin: string;
  private readonly prefix: string;
  private readonly defaultRoute: string;
  private readonly maxHistoryEntries: number;
  private readonly storage: StoragePort;
  private adapter: NavigationAdapter | undefined;
  private readonly rules = new Map<string, RouteRule>();
  private readonly beforeHooks = new Set<NavigationHook>();
  private readonly afterHooks = new Set<NavigationHook>();
  private readonly history: string[] = [];
  private disposed = false;
  private activeNavigation: AbortController | null = null;

  constructor(options: NavigationEngineOptions) {
    const parsedOrigin = new URL(options.origin);
    if (parsedOrigin.protocol !== "https:" && parsedOrigin.protocol !== "http:") {
      throw new TypeError("Navigo origin must use HTTP or HTTPS.");
    }
    this.origin = parsedOrigin.origin;
    this.prefix = options.storagePrefix ?? "navigo:";
    this.defaultRoute = resolveSafeUrl(options.defaultRoute ?? "/", this.origin) ?? "/";
    this.maxHistoryEntries = Number.isSafeInteger(options.maxHistoryEntries) && (options.maxHistoryEntries ?? 0) > 0
      ? Math.min(options.maxHistoryEntries!, 500) : 50;
    this.storage = options.storage ?? new MemoryStorage();
    this.adapter = options.adapter;
    const storedHistory = this.storage.getItem(this.prefix + "history");
    if (storedHistory) {
      try {
        const parsed: unknown = JSON.parse(storedHistory);
        if (Array.isArray(parsed)) {
          for (const entry of parsed.slice(-this.maxHistoryEntries)) {
            if (typeof entry !== "string") continue;
            const safe = this.resolve(entry);
            if (safe && this.history.at(-1) !== safe) this.history.push(safe);
          }
        }
      } catch { this.storage.removeItem(this.prefix + "history"); }
    }
  }

  /** Returns the configured origin. */
  getOrigin(): string { return this.origin; }

  /** Updates the adapter without replacing the engine or its registered policies. */
  setAdapter(adapter?: NavigationAdapter | null): void { this.assertActive(); this.adapter = adapter ?? undefined; }

  /** Registers or replaces a route guard. Invalid patterns are rejected early. */
  registerRule(rule: RouteRule): void {
    this.assertActive();
    if (!rule.pattern || typeof rule.guard !== "function") throw new TypeError("A route rule requires a pattern and guard.");
    this.rules.set(rule.pattern, rule);
  }

  /** Removes a route guard by its original pattern. */
  unregisterRule(pattern: string): boolean { this.assertActive(); return this.rules.delete(pattern); }

  /** Registers a before-navigation hook and returns an idempotent unsubscribe function. */
  beforeEach(hook: NavigationHook): () => void {
    this.assertActive(); this.beforeHooks.add(hook);
    let active = true;
    return () => { if (active) { active = false; this.beforeHooks.delete(hook); } };
  }

  /** Registers an after-navigation hook and returns an idempotent unsubscribe function. */
  afterEach(hook: NavigationHook): () => void {
    this.assertActive(); this.afterHooks.add(hook);
    let active = true;
    return () => { if (active) { active = false; this.afterHooks.delete(hook); } };
  }

  /** Resolves a route against this engine's configured origin. */
  resolve(target: string | URL): string | null { return resolveSafeUrl(target, this.origin); }

  /**
   * Navigates only through an explicitly supplied adapter. Guards and hooks
   * fail closed; redirect destinations are validated and evaluated once.
   */
  async navigate(target: string | URL, options: NavigateOptions = {}): Promise<NavigationResult> {
    this.assertActive();
    const safeTarget = this.resolve(target);
    if (!safeTarget) return { ok: false, reason: "invalid-target" };
    const destination = options.params ? appendQueryParams(safeTarget, options.params) : safeTarget;
    const from = this.adapter ? this.safeCurrentUrl() : this.defaultRoute;
    const controller = new AbortController();
    this.activeNavigation?.abort("Superseded by a newer navigation.");
    this.activeNavigation = controller;
    const abort = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) abort();
    else options.signal?.addEventListener("abort", abort, { once: true });
    const context: NavigationContext = { to: destination, from, signal: controller.signal, meta: options.meta };

    try {
      if (controller.signal.aborted) return { ok: false, reason: "blocked", url: destination };
      if (options.guard !== undefined) {
        let allowed = false;
        try { allowed = typeof options.guard === "boolean" ? options.guard : await options.guard(); }
        catch { return { ok: false, reason: "blocked", url: destination }; }
        if (!allowed) return { ok: false, reason: "blocked", url: destination };
      }

      for (const rule of this.rules.values()) {
        if (!matchRoutePattern(rule.pattern, destination).matches) continue;
        let decision: boolean | string;
        try { decision = await rule.guard(context); }
        catch { return { ok: false, reason: "blocked", url: destination }; }
        if (decision !== true) {
          const redirect = typeof decision === "string" ? decision : rule.fallback;
          if (redirect) {
            const safeRedirect = this.resolve(redirect);
            if (safeRedirect) return { ok: false, reason: "blocked", url: destination, redirect: safeRedirect };
          }
          return { ok: false, reason: "blocked", url: destination };
        }
      }

      for (const hook of this.beforeHooks) {
        if (controller.signal.aborted) return { ok: false, reason: "blocked", url: destination };
        try {
          if (await hook(context) === false) return { ok: false, reason: "blocked", url: destination };
        } catch {
          return { ok: false, reason: "blocked", url: destination };
        }
      }

      if (!this.adapter) return { ok: false, reason: "adapter-unavailable", url: destination };
      try {
        await this.adapter.navigate(destination, { replace: options.replace === true, state: options.state, signal: controller.signal });
      } catch (error) {
        return { ok: false, reason: "adapter-error", url: destination, error };
      }
      if (controller.signal.aborted) return { ok: false, reason: "blocked", url: destination };
      this.pushHistory(destination);
      for (const hook of this.afterHooks) {
        try { await hook(context); } catch { /* post-navigation observers cannot undo a completed navigation */ }
      }
      return { ok: true, url: destination };
    } finally {
      options.signal?.removeEventListener("abort", abort);
      if (this.activeNavigation === controller) this.activeNavigation = null;
    }
  }

  /** Returns a copy of the bounded internal navigation history. */
  getHistory(): readonly string[] { return [...this.history]; }

  /** Clears transient navigation state and prevents future calls. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activeNavigation?.abort("Navigation engine disposed.");
    this.activeNavigation = null;
    this.rules.clear(); this.beforeHooks.clear(); this.afterHooks.clear(); this.history.length = 0;
    this.adapter = undefined;
  }

  private safeCurrentUrl(): string {
    try { return this.resolve(this.adapter!.getCurrentUrl()) ?? this.defaultRoute; }
    catch { return this.defaultRoute; }
  }

  private pushHistory(url: string): void {
    if (this.history.at(-1) === url) return;
    this.history.push(url);
    if (this.history.length > this.maxHistoryEntries) this.history.splice(0, this.history.length - this.maxHistoryEntries);
    try { this.storage.setItem(this.prefix + "history", JSON.stringify(this.history)); } catch { /* persistence is optional */ }
  }

  private assertActive(): void { if (this.disposed) throw new Error("Navigo engine has been disposed."); }
}
