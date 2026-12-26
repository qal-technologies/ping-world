import type {
  NavigationAdapter,
  NavigationContext,
  NavigationEngineOptions,
  NavigationHook,
  NavigationResult,
  NavigateOptions,
  RouteRule,
  StoragePort,
} from "./types.js";
import { matchRoutePattern, resolveSafeUrl } from "./url.js";
import { MemoryStorage } from "./storage.js";

/**
 * Isolated navigation policy engine. It has no framework or process-wide
 * singleton dependency. Create one instance per app runtime and dispose it
 * when that runtime is torn down.
 *
 * Route guards improve navigation UX only. Protected data and APIs must still
 * perform authorization on the server.
 */
export class NavigationEngine {
  private readonly origin: string;
  private readonly basePath: string;
  private readonly prefix: string;
  private readonly defaultRoute: string;
  private readonly maxHistoryEntries: number;
  private readonly maxUrlLength: number;
  private readonly storage: StoragePort;
  private adapter: NavigationAdapter | undefined;
  private readonly rules = new Map<string, RouteRule>();
  private readonly beforeHooks = new Set<NavigationHook>();
  private readonly afterHooks = new Set<NavigationHook>();
  private readonly history: string[] = [];
  private disposed = false;
  private activeNavigation: AbortController | null = null;

  constructor(options: NavigationEngineOptions) {
    if (!options || typeof options.origin !== "string") {
      throw new TypeError("Navigo requires an HTTP or HTTPS origin.");
    }
    const parsedOrigin = new URL(options.origin);
    if (
      (parsedOrigin.protocol !== "https:" && parsedOrigin.protocol !== "http:") ||
      parsedOrigin.username ||
      parsedOrigin.password ||
      parsedOrigin.pathname !== "/" ||
      parsedOrigin.search ||
      parsedOrigin.hash
    ) {
      throw new TypeError("Navigo origin must be a credential-free origin without a path, query or fragment.");
    }

    this.origin = parsedOrigin.origin;
    this.basePath = this.normalizeBasePath(options.basePath ?? "/");
    this.prefix = this.validatePrefix(options.storagePrefix ?? "navigo:");
    this.maxHistoryEntries = this.boundedInteger(options.maxHistoryEntries, 50, 1, 500);
    this.maxUrlLength = this.boundedInteger(options.maxUrlLength, 8192, 256, 32768);
    this.storage = options.storage ?? new MemoryStorage();
    this.adapter = options.adapter;

    const defaultRoute = this.resolve(options.defaultRoute ?? "/");
    if (!defaultRoute) throw new TypeError("Navigo defaultRoute must be a safe same-origin path.");
    this.defaultRoute = defaultRoute;
    this.restoreHistory();
  }

  /** Returns the canonical configured origin. */
  getOrigin(): string {
    this.assertActive();
    return this.origin;
  }

  /** Returns the normalized application mount path. */
  getBasePath(): string {
    this.assertActive();
    return this.basePath;
  }

  /** Replaces the adapter without discarding route policies or history. */
  setAdapter(adapter?: NavigationAdapter): void {
    this.assertActive();
    this.adapter = adapter;
  }

  /** Registers or replaces a route guard. Invalid rules fail immediately. */
  registerRule(rule: RouteRule): void {
    this.assertActive();
    if (
      !rule ||
      typeof rule.pattern !== "string" ||
      !rule.pattern.trim() ||
      rule.pattern.length > 512 ||
      /[\u0000-\u001f\u007f]/.test(rule.pattern) ||
      typeof rule.guard !== "function"
    ) {
      throw new TypeError("A route rule requires a valid pattern and guard function.");
    }
    this.rules.set(rule.pattern, rule);
  }

  /** Registers multiple route rules in order. */
  registerRules(rules: readonly RouteRule[]): void {
    this.assertActive();
    for (const rule of rules) this.registerRule(rule);
  }

  /** Removes a route guard by its original pattern. */
  unregisterRule(pattern: string): boolean {
    this.assertActive();
    return this.rules.delete(pattern);
  }

  /** Removes all registered route guards. */
  clearRules(): void {
    this.assertActive();
    this.rules.clear();
  }

  /** Registers a before-navigation hook and returns an idempotent unsubscribe. */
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

  /** Registers an after-navigation hook and returns an idempotent unsubscribe. */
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

  /** Resolves and validates a same-origin URL, applying the configured base path once. */
  resolve(target: string | URL): string | null {
    const resolved = resolveSafeUrl(target, this.origin);
    if (!resolved || resolved.length > this.maxUrlLength) return null;
    if (this.basePath === "/") return resolved;

    try {
      const url = new URL(resolved, this.origin);
      if (url.pathname === this.basePath || url.pathname.startsWith(this.basePath + "/")) {
        return url.pathname + url.search + url.hash;
      }
      const suffix = url.pathname === "/" ? "" : url.pathname;
      const path = this.basePath + suffix;
      const result = path + url.search + url.hash;
      return result.length <= this.maxUrlLength ? result : null;
    } catch {
      return null;
    }
  }

  /**
   * Runs guards and hooks before asking the configured adapter to navigate.
   * The latest navigation wins: a newer call aborts pending guards/hooks from
   * an older call. Adapters should honour the supplied AbortSignal as well.
   */
  async navigate(target: string | URL, options: NavigateOptions = {}): Promise<NavigationResult> {
    this.assertActive();
    const safeTarget = this.resolve(target);
    if (!safeTarget) return { ok: false, reason: "invalid-target" };

    let destination = safeTarget;
    try {
      if (options.params) {
        const url = new URL(destination, this.origin);
        for (const [key, value] of Object.entries(options.params)) {
          if (value === undefined || value === null) continue;
          if (!key || key.length > 256) return { ok: false, reason: "invalid-target" };
          if (Array.isArray(value)) {
            if (value.length > 100) return { ok: false, reason: "invalid-target" };
            for (const item of value) url.searchParams.append(key, String(item));
          } else {
            url.searchParams.set(key, String(value));
          }
        }
        destination = url.pathname + url.search + url.hash;
        if (destination.length > this.maxUrlLength) return { ok: false, reason: "invalid-target" };
      }
    } catch {
      return { ok: false, reason: "invalid-target" };
    }

    const from = this.adapter ? this.safeCurrentUrl() : this.defaultRoute;
    const controller = new AbortController();
    this.activeNavigation?.abort("Superseded by a newer navigation.");
    this.activeNavigation = controller;

    const abortFromCaller = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) abortFromCaller();
    else options.signal?.addEventListener("abort", abortFromCaller, { once: true });

    const pathname = new URL(destination, this.origin).pathname;
    const contextBase = {
      to: destination,
      from,
      signal: controller.signal,
      meta: options.meta,
    };

    try {
      if (controller.signal.aborted) return { ok: false, reason: "aborted", url: destination };

      if (options.guard !== undefined) {
        let allowed = false;
        try {
          allowed = typeof options.guard === "boolean" ? options.guard : await options.guard();
        } catch {
          return { ok: false, reason: "blocked", url: destination };
        }
        if (controller.signal.aborted) return { ok: false, reason: "aborted", url: destination };
        if (!allowed) return { ok: false, reason: "blocked", url: destination };
      }

      for (const rule of this.rules.values()) {
        const match = matchRoutePattern(rule.pattern, pathname);
        if (!match.matches) continue;
        const context: NavigationContext = { ...contextBase, params: match.params };
        let decision: boolean | string;
        try {
          decision = await rule.guard(context);
        } catch {
          return { ok: false, reason: "blocked", url: destination };
        }
        if (controller.signal.aborted) return { ok: false, reason: "aborted", url: destination };
        if (decision !== true) {
          const redirect = typeof decision === "string" ? decision : rule.fallback;
          if (redirect) {
            const safeRedirect = this.resolve(redirect);
            if (safeRedirect) return { ok: false, reason: "blocked", url: destination, redirect: safeRedirect };
          }
          return { ok: false, reason: "blocked", url: destination };
        }
      }

      const context: NavigationContext = { ...contextBase };
      for (const hook of this.beforeHooks) {
        if (controller.signal.aborted) return { ok: false, reason: "aborted", url: destination };
        try {
          if (await hook(context) === false) return { ok: false, reason: "blocked", url: destination };
        } catch {
          return { ok: false, reason: "blocked", url: destination };
        }
      }

      if (controller.signal.aborted) return { ok: false, reason: "aborted", url: destination };
      if (!this.adapter) return { ok: false, reason: "adapter-unavailable", url: destination };

      try {
        await this.adapter.navigate(destination, {
          replace: options.replace === true,
          state: options.state,
          signal: controller.signal,
        });
      } catch (error) {
        return controller.signal.aborted
          ? { ok: false, reason: "aborted", url: destination }
          : { ok: false, reason: "adapter-error", url: destination, error };
      }

      if (controller.signal.aborted) return { ok: false, reason: "aborted", url: destination };
      this.pushHistory(destination, options.replace === true);

      for (const hook of this.afterHooks) {
        try {
          await hook(context);
        } catch {
          // Post-navigation observers cannot undo a completed navigation.
        }
      }
      return { ok: true, url: destination };
    } finally {
      options.signal?.removeEventListener("abort", abortFromCaller);
      if (this.activeNavigation === controller) this.activeNavigation = null;
    }
  }

  /** Navigates to the previous successful internal destination, if one exists. */
  async back(fallback?: string): Promise<NavigationResult> {
    this.assertActive();
    const previous = this.history.length > 1 ? this.history[this.history.length - 2] : fallback;
    if (!previous) return { ok: false, reason: "blocked" };
    return this.navigate(previous, { replace: true });
  }

  /** Returns a defensive copy of bounded navigation history. */
  getHistory(): readonly string[] {
    this.assertActive();
    return [...this.history];
  }

  /** Clears the history stack and its persisted snapshot. */
  clearHistory(): void {
    this.assertActive();
    this.history.length = 0;
    try { this.storage.removeItem(this.prefix + "history"); } catch { /* storage is best-effort */ }
  }

  /** Stops pending navigation and releases rules, hooks and adapter references. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activeNavigation?.abort("Navigation engine disposed.");
    this.activeNavigation = null;
    this.rules.clear();
    this.beforeHooks.clear();
    this.afterHooks.clear();
    this.history.length = 0;
    this.adapter = undefined;
  }

  private safeCurrentUrl(): string {
    try {
      return this.adapter ? this.resolve(this.adapter.getCurrentUrl()) ?? this.defaultRoute : this.defaultRoute;
    } catch {
      return this.defaultRoute;
    }
  }

  private pushHistory(url: string, replace: boolean): void {
    if (replace && this.history.length > 0) this.history[this.history.length - 1] = url;
    else if (this.history.at(-1) !== url) this.history.push(url);
    if (this.history.length > this.maxHistoryEntries) {
      this.history.splice(0, this.history.length - this.maxHistoryEntries);
    }
    try {
      this.storage.setItem(this.prefix + "history", JSON.stringify(this.history));
    } catch {
      // Navigation must not fail because optional history persistence failed.
    }
  }

  private restoreHistory(): void {
    try {
      const raw = this.storage.getItem(this.prefix + "history");
      if (!raw || raw.length > 128_000) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const safe = parsed
        .slice(-this.maxHistoryEntries)
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => this.resolve(entry))
        .filter((entry): entry is string => entry !== null);
      this.history.push(...safe);
    } catch {
      try { this.storage.removeItem(this.prefix + "history"); } catch { /* best-effort cleanup */ }
    }
  }

  private normalizeBasePath(value: string): string {
    if (typeof value !== "string" || value.length > 512 || /[\u0000-\u001f\u007f?#]/.test(value) || value.includes("\\")) {
      throw new TypeError("Navigo basePath must be a safe absolute pathname.");
    }
    const path = "/" + value.split("/").filter(Boolean).join("/");
    if (path === "/") return "/";
    const resolved = resolveSafeUrl(path, this.origin);
    if (!resolved || resolved.includes("?") || resolved.includes("#")) {
      throw new TypeError("Navigo basePath must be a safe absolute pathname.");
    }
    return resolved.replace(/\/$/, "");
  }

  private validatePrefix(value: string): string {
    if (typeof value !== "string" || !value.trim() || value.length > 128 || /[\u0000-\u001f\u007f]/.test(value)) {
      throw new TypeError("Navigo storagePrefix must be a non-empty string of at most 128 characters.");
    }
    return value;
  }

  private boundedInteger(value: number | undefined, fallback: number, min: number, max: number): number {
    if (value === undefined) return fallback;
    if (!Number.isSafeInteger(value) || value < min) throw new RangeError("Navigo numeric limits must be positive safe integers.");
    return Math.min(value, max);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error("Navigo engine has been disposed.");
  }
}
