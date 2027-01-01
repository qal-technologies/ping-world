/**
 * Navigo - Next-Generation Universal Navigation & Security Engine
 * Zero external package dependencies.
 *
 * Capabilities:
 * - Smart Origin Tracking & Auto-Resume on Login/Register
 * - Form Input Progress Recovery & State Preservation
 * - Last Location Tracking & Instant Resume
 * - Secure Declarative, Bulk & Runtime Route Guards
 * - Data-Saver & Slow-Network-Aware Speculation Rules API Prefetching
 * - URL Sanitization & Open-Redirect Protection
 * - Safe Internal History Stack (Prevents website escape on back())
 * - Breadcrumbs & Deep Query Serialization
 * - Echo-Safe Cross-Tab Synchronized Navigation (BroadcastChannel)
 * - Server-Side Route Lock & Bot/Crawler Defense Suite
 *
 * @packageDocumentation
 */

import { NavigoCore } from './core';
import { NavigationEngine } from '@ping-world/navigo/engine';
import type { NavigationAdapter, NavigationContext } from '@ping-world/navigo/types';
import { buildQueryString, matchRoutePattern, resolveSafeUrl, validateRoutePattern } from '@ping-world/navigo/url';
import type {
  BroadcastFilter,
  BroadcastPayload,
  NavigoBreadcrumb,
  NavigoConfig,
  NavigoRouterAdapter,
  NavigationHook,
  NavigationOptions,
  NavigationTarget,
  QueryParams,
  RouteGuardHandler,
  RouteParams,
  SecureRouteRule,
} from './types';

export interface RouteOptions extends NavigationOptions {
  /** If true, preserves current URL to return to after action completes */
  saveCurrent?: boolean;
}

// Keep browser state tab-scoped; server imports must never retain request state.
const browserCore = typeof window !== 'undefined' ? NavigoCore.getInstance() : null;
const getCore = () => browserCore ?? NavigoCore.create();
let activeEngine: NavigationEngine | null = null;
const engineStack: NavigationEngine[] = [];
const registeredRules = new Map<string, SecureRouteRule>();
const beforeHooks = new Set<NavigationHook>();
const afterHooks = new Set<NavigationHook>();
const beforeHookUnsubs = new Map<NavigationEngine, Map<NavigationHook, () => void>>();
const afterHookUnsubs = new Map<NavigationEngine, Map<NavigationHook, () => void>>();

function toEngineRule(rule: SecureRouteRule, pattern: string) {
  return {
    pattern,
    guard: async (context: NavigationContext) => {
      const decision = typeof rule.guard === 'boolean'
        ? rule.guard
        : await rule.guard(context.to, context.from, { params: context.params, signal: context.signal });
      if (decision !== true) {
        const navigationOptions = context.meta?.__navigoOptions as NavigationOptions | undefined;
        // Resume the attempted destination after authentication, not the page
        // the user happened to be viewing before the protected navigation.
        // String decisions are redirects too, so they must preserve the origin.
        if (navigationOptions?.saveOrigin !== false) getCore().saveOrigin(context.to);
        try {
          rule.onDenied?.(context.to, context.from);
        } catch {
          // A denial observer must not prevent the configured redirect/fallback.
        }
      }
      return decision;
    },
    ...(rule.fallback !== undefined ? { fallback: rule.fallback } : {}),
  };
}

function validateLegacyRule(rule: SecureRouteRule): string[] {
  if (!rule || (typeof rule.guard !== 'boolean' && typeof rule.guard !== 'function')) {
    throw new TypeError('Navigo route rules require a boolean or guard function.');
  }
  const patterns = Array.isArray(rule.pattern) ? rule.pattern : [rule.pattern];
  if (patterns.length === 0 || patterns.length > 128) {
    throw new RangeError('Navigo route rules must contain between 1 and 128 patterns.');
  }
  for (const pattern of patterns) validateRoutePattern(pattern);
  if (rule.fallback !== undefined && !resolveSafeUrl(rule.fallback, 'https://navigo.invalid')) {
    throw new TypeError('Navigo route rule fallback must be a safe same-origin path.');
  }
  return patterns;
}

function installHooks(engine: NavigationEngine): void {
  let before = beforeHookUnsubs.get(engine);
  if (!before) { before = new Map(); beforeHookUnsubs.set(engine, before); }
  for (const hook of beforeHooks) {
    if (!before.has(hook)) {
      before.set(hook, engine.beforeEach(context => hook(
        context.to,
        context.from,
        context.meta?.__navigoOptions as NavigationOptions | undefined,
      )));
    }
  }

  let after = afterHookUnsubs.get(engine);
  if (!after) { after = new Map(); afterHookUnsubs.set(engine, after); }
  for (const hook of afterHooks) {
    if (!after.has(hook)) {
      after.set(hook, engine.afterEach(context => hook(
        context.to,
        context.from,
        context.meta?.__navigoOptions as NavigationOptions | undefined,
      )));
    }
  }
}

function removeEngineHooks(engine: NavigationEngine): void {
  for (const unsubscribe of beforeHookUnsubs.get(engine)?.values() ?? []) unsubscribe();
  for (const unsubscribe of afterHookUnsubs.get(engine)?.values() ?? []) unsubscribe();
  beforeHookUnsubs.delete(engine);
  afterHookUnsubs.delete(engine);
}

function installEngineState(engine: NavigationEngine): void {
  engine.registerRules([...registeredRules].map(([pattern, rule]) => toEngineRule(rule, pattern)));
  installHooks(engine);
}

function removeHookFromEngines(
  hook: NavigationHook,
  registry: Map<NavigationEngine, Map<NavigationHook, () => void>>,
): void {
  for (const [engine, hooks] of registry) {
    hooks.get(hook)?.();
    hooks.delete(hook);
    if (hooks.size === 0) registry.delete(engine);
  }
}

/**
 * Universal Navigation and Routing Engine.
 * Usable anywhere in client-side TypeScript/JavaScript or paired with Next.js, React, Vue, & Vanilla apps.
 */
export const Navigo = {
  // ── Global Configuration ───────────────────────────────────────────────────

  /**
   * Configures or re-configures the global Navigo settings at runtime.
   *
   * @param config - Partial configuration settings to override defaults.
   * @example
   * ```ts
   * Navigo.configure({
   *   defaultLoginRoute: '/login',
   *   defaultHomeRoute: '/dashboard',
   *   rememberLastLocation: true,
   *   preserveFormInputs: true,
   * });
   * ```
   */
  configure(config: Partial<NavigoConfig>): void {
    getCore().configure(config);
  },

  /**
   * Retrieves the currently active Navigo configuration settings.
   */
  getConfig(): Readonly<Required<NavigoConfig>> {
    return getCore().getConfig();
  },

  // ── Core Navigation ────────────────────────────────────────────────────────

  /**
   * Universal navigation method with guard checks, open-redirect protection, and options.
   *
   * @param route - Target URL, pathname, or RouteDescriptor object.
   * @param options - Navigation behavior options (replace, fallback, query params, etc.).
   * @returns Promise resolving to `true` if navigation succeeded, or `false` if blocked.
   * @example
   * ```ts
   * await Navigo.to('/dashboard');
   * ```
   */
  async to(
    route: NavigationTarget,
    options: NavigationOptions = {},
  ): Promise<boolean> {
    if (!activeEngine) return getCore().navigate(route, options);

    const legacyCore = getCore();
    const from = typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : '/';
    if (options.saveOrigin) legacyCore.saveOrigin();
    if (legacyCore.getConfig().rememberLastLocation) legacyCore.trackLastLocation();
    if (options.preserveForm || legacyCore.getConfig().preserveFormInputs) {
      legacyCore.saveFormState();
    }

    const navigationGuard = options.guard;
    const engineGuard = typeof navigationGuard === 'function'
      ? async () => await navigationGuard()
      : navigationGuard;
    const result = await activeEngine.navigate(route, {
      replace: options.replace === true,
      state: options.state,
      params: options.params,
      guard: engineGuard,
      scroll: options.scroll ?? true,
      hard: options.hard === true,
      allowExternal: options.allowExternal,
      meta: { ...options.meta, __navigoOptions: options },
    });

    if (!result.ok && result.reason === 'blocked' && options.fallback) {
      if (options.saveOrigin !== false) legacyCore.saveOrigin(from);
      await activeEngine.navigate(options.fallback, { replace: true });
    }
    if (result.ok && typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('navigo_navigate', {
          detail: { to: result.url, from, options },
        }));
      } catch { /* DOM event bridge is optional */ }
      if (options.restoreForm) {
        const restore = () => legacyCore.restoreFormState();
        if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(restore);
        else window.setTimeout(restore, 0);
      }
    }
    return result.ok;
  },

  /**
   * Replaces current history entry with target route (prevents back button return).
   *
   * @param route - Target URL, pathname, or RouteDescriptor object.
   * @param options - Navigation behavior options.
   * @example
   * ```ts
   * await Navigo.replace('/checkout/success');
   * ```
   */
  async replace(
    route: NavigationTarget,
    options: NavigationOptions = {},
  ): Promise<boolean> {
    return Navigo.to(route, { ...options, replace: true });
  },

  /** Navigates forward through Navigo's guarded in-app history. */
  async forward(): Promise<void> {
    if (activeEngine) {
      await activeEngine.forward();
      return;
    }
    if (typeof window !== "undefined") window.history.forward();
  },

  /** Adds a validated transient history entry through the active adapter. */
  async pushState(
    state: Readonly<Record<string, unknown>>,
    target?: string | URL,
  ): Promise<boolean> {
    return activeEngine ? activeEngine.pushState(state, target) : false;
  },

  /** Replaces a validated transient history entry through the active adapter. */
  async replaceState(
    state: Readonly<Record<string, unknown>>,
    target?: string | URL,
  ): Promise<boolean> {
    return activeEngine ? activeEngine.replaceState(state, target) : false;
  },

  /** Performs a native back action for a transient state entry. */
  async historyBack(): Promise<boolean> {
    if (activeEngine) return activeEngine.historyBack();
    if (typeof window === "undefined") return false;
    window.history.back();
    return true;
  },

  /** Performs a native forward action for a transient state entry. */
  async historyForward(): Promise<boolean> {
    if (activeEngine) return activeEngine.historyForward();
    if (typeof window === "undefined") return false;
    window.history.forward();
    return true;
  },

  /** Refreshes the active route through the registered host-router adapter. */
  async refresh(): Promise<boolean> {
    if (activeEngine) return activeEngine.refresh();
    if (typeof window === "undefined") return false;
    window.location.reload();
    return true;
  },

  /** Forces a full-document reload through the active adapter or safe browser fallback. */
  async hardRefresh(): Promise<boolean> {
    if (activeEngine) {
      const refreshed = await activeEngine.hardRefresh();
      if (refreshed) return true;
    }
    if (typeof window === "undefined") return false;
    window.location.reload();
    return true;
  },

  /**
   * Intelligently navigates back within the app's internal history stack.
   * If the user reached the site directly via URL bar or external link,
   * it routes to the designated fallback instead of exiting the site.
   *
   * @param fallback - Safe destination if no internal history exists.
   * @example
   * ```ts
   * await Navigo.back('/dashboard');
   * ```
   */
  async back(fallback?: string): Promise<void> {
    const target = fallback || getCore().getConfig().defaultHomeRoute;
    if (activeEngine) { await activeEngine.back(target); return; }
    return getCore().back(target);
  },

  /**
   * Checks whether the user can navigate back within the current application session.
   *
   * @returns `true` if internal history steps > 1, otherwise `false`.
   */
  canGoBack(): boolean {
    return activeEngine ? activeEngine.getSnapshot().canGoBack : getCore().canGoBack();
  },

  /**
   * Forces a hard page reload navigation using `window.location.replace`.
   *
   * @param route - Target URL or path string.
   */
  async igno(route: string): Promise<void> {
    await Navigo.to(route, { replace: true, hard: true });
  },

  // ── Smart Origin Tracking & Authentication Resume ──────────────────────────

  /**
   * Saves the current page URL as the resume target in safe storage.
   * Survives page reloads, tab switches, and OAuth/SSO redirects.
   *
   * @param customOrigin - Optional specific URL/path to save.
   * @example
   * ```ts
   * Navigo.saveOrigin();
   * ```
   */
  saveOrigin(customOrigin?: string): void {
    getCore().saveOrigin(customOrigin);
  },

  /**
   * Retrieves the saved resume target or returns the designated fallback.
   *
   * @param fallback - URL to return if no origin was saved.
   */
  getOrigin(fallback?: string): string {
    return getCore().getOrigin(fallback);
  },

  /**
   * Clears the stored resume origin from safe storage.
   *
   * @example
   * ```ts
   * Navigo.clearOrigin();
   * ```
   */
  clearOrigin(): void {
    getCore().clearOrigin();
  },

  /**
   * Resumes navigation back to where the user was before visiting login or register.
   * Automatically clears the stored origin once consumed to prevent repeated loops.
   *
   * @param fallback - Route to navigate to if no origin is recorded.
   * @param options - Additional navigation options.
   * @example
   * ```ts
   * await Navigo.resume('/dashboard');
   * ```
   */
  async resume(
    fallback?: string,
    options: NavigationOptions = {},
  ): Promise<void> {
    const core = getCore();
    const target = core.getOrigin(fallback);
    const resumed = await Navigo.to(target, { ...options, replace: true });
    // Keep the saved origin when a guard or adapter prevents navigation so
    // the user can retry after the underlying problem is resolved.
    if (resumed) core.clearOrigin();
  },

  /**
   * Smart login routing helper:
   * - Records current location as resume origin (unless `saveCurrent: false`).
   * - Navigates to the login route.
   *
   * @param route - Custom login route (defaults to configured `defaultLoginRoute` or '/login').
   * @param options - Route options including replace, fallback, and query params.
   * @example
   * ```ts
   * // User clicked "Sign In" in header
   * await Navigo.login();
   *
   * // Custom login route with query parameters
   * await Navigo.login('/auth/login', { params: { plan: 'pro' } });
   * ```
   */
  async login(route?: string, options?: RouteOptions): Promise<void> {
    const goTo = route?.trim() || getCore().getConfig().defaultLoginRoute;
    const targetOrigin =
      options?.fallback ||
      (typeof window !== 'undefined' ?
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      : '/');

    if (options?.saveCurrent !== false) {
      getCore().saveOrigin(targetOrigin);
    }

    await Navigo.to(goTo, {
      replace: options?.replace ?? false,
      fallback: options?.fallback,
      params: options?.params,
      state: options?.state,
    });
  },

  /**
   * Smart register routing helper:
   * - Preserves user's origin so they return to their target after registration.
   * - Navigates to the register route.
   *
   * @param route - Custom register route (defaults to configured `defaultRegisterRoute` or '/register').
   * @param options - Route options.
   * @example
   * ```ts
   * await Navigo.register('/signup');
   * ```
   */
  async register(route?: string, options?: RouteOptions): Promise<void> {
    const goTo = route?.trim() || getCore().getConfig().defaultRegisterRoute;
    const targetOrigin =
      options?.fallback ||
      (typeof window !== 'undefined' ?
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      : '/');

    if (options?.saveCurrent !== false) {
      getCore().saveOrigin(targetOrigin);
    }

    await Navigo.to(goTo, {
      replace: options?.replace ?? false,
      fallback: options?.fallback,
      params: options?.params,
      state: options?.state,
    });
  },

  // ── Form Input Progress Preservation & Recovery ────────────────────────────

  /**
   * Captures and safely stores form inputs within a container.
   *
   * Scans for inputs tagged with `id`, `name`, or `data-navigo-id`.
   * Sensitive fields (passwords, credit cards, CVVs, tokens) are strictly excluded.
   *
   * @param target - Optional form element, container element, or CSS selector string.
   * @returns `true` if inputs were saved, `false` otherwise.
   * @example
   * ```ts
   * // Save form before leaving
   * Navigo.saveFormState('#onboarding-form');
   * ```
   */
  saveFormState(target?: string | HTMLElement): boolean {
    return getCore().saveFormState(target);
  },

  /**
   * Restores previously preserved form inputs for the current route.
   *
   * Dispatches synthetic events so controlled state hooks (React/Vue) update immediately.
   * **Once restored and confirmed, clears the state from storage to avoid memory clog.**
   *
   * @param target - Optional form element, container element, or CSS selector string.
   * @returns `true` if inputs were restored, `false` otherwise.
   * @example
   * ```ts
   * Navigo.restoreFormState('#onboarding-form');
   * ```
   */
  restoreFormState(target?: string | HTMLElement): boolean {
    return getCore().restoreFormState(target);
  },

  /**
   * Clears preserved form state for the current route or specified route.
   */
  clearFormState(route?: string): void {
    getCore().clearFormState(route);
  },

  // ── Last Location Tracking & Restoration ───────────────────────────────────

  /**
   * Records the user's current location to memory/storage.
   * Call on the root layout or application root to enable session resumption.
   *
   * @example
   * ```ts
   * Navigo.trackLastLocation();
   * ```
   */
  trackLastLocation(): void {
    getCore().trackLastLocation();
  },

  /**
   * Retrieves the user's last remembered location URL string.
   *
   * @param fallback - Fallback destination if no location was recorded.
   */
  getLastLocation(fallback?: string): string {
    return getCore().getLastLocation(fallback);
  },

  /**
   * Navigates the user to their last remembered location.
   *
   * @param fallback - Fallback destination.
   * @param options - Navigation options.
   * @example
   * ```ts
   * // In root component on user login:
   * await Navigo.resumeLastLocation('/dashboard');
   * ```
   */
  async resumeLastLocation(
    fallback?: string,
    options: NavigationOptions = {},
  ): Promise<boolean> {
    const target = getCore().getLastLocation(fallback);
    return Navigo.to(target, options);
  },

  // ── Secure Routing & Route Guards ──────────────────────────────────────────

  /**
   * Declares one or more secured route patterns (e.g. "/settings/*", ["/admin", "/admin/*"]).
   * Navigation is blocked unless the guard condition or function evaluates to true.
   *
   * @param pattern - Single pattern or array of patterns to protect.
   * @param guard - Boolean value or asynchronous function returning boolean.
   * @param fallback - Redirect path if denied.
   * @param onDenied - Optional callback triggered when access is denied.
   * @example
   * ```ts
   * Navigo.secure(['/settings/*', '/account/*'], isUserLoggedIn, '/login');
   * ```
   */
  secure(
    pattern: string | string[],
    guard: boolean | RouteGuardHandler,
    fallback?: string,
    onDenied?: (to: string, from: string) => void,
  ): void {
    Navigo.registerRule({
      pattern,
      guard,
      fallback: fallback || getCore().getConfig().defaultLoginRoute,
      onDenied,
    });
  },

  /**
   * Declares multiple secured route patterns in bulk with a shared guard.
   *
   * @param patterns - Array of path patterns.
   * @param guard - Guard condition or asynchronous evaluation function.
   * @param fallback - Redirect path if denied.
   * @param onDenied - Optional callback triggered when denied.
   * @example
   * ```ts
   * Navigo.secureMany(['/dashboard/*', '/reports/*', '/billing/*'], isUserAuthorized, '/login');
   * ```
   */
  secureMany(
    patterns: string[],
    guard: boolean | RouteGuardHandler,
    fallback?: string,
    onDenied?: (to: string, from: string) => void,
  ): void {
    this.secure(patterns, guard, fallback, onDenied);
  },

  /**
   * Registers a full route security rule object.
   */
  registerRule(rule: SecureRouteRule): void {
    Navigo.registerRules([rule]);
  },

  /**
   * Validates and applies a route-policy batch atomically across active engines.
   */
  registerRules(rules: SecureRouteRule[]): void {
    if (!Array.isArray(rules) || rules.length > 128) {
      throw new RangeError('Navigo route-rule batches must contain at most 128 rules.');
    }
    const expanded = new Map<string, SecureRouteRule>();
    for (const rule of rules) {
      for (const pattern of validateLegacyRule(rule)) {
        expanded.set(pattern, { ...rule, pattern });
        if (expanded.size > 512) {
          throw new RangeError('Navigo route-rule batches may expand to at most 512 unique patterns.');
        }
      }
    }
    const newPatternCount = [...expanded.keys()].filter(pattern => !registeredRules.has(pattern)).length;
    if (registeredRules.size + newPatternCount > 512) {
      throw new RangeError('Navigo route policy registry limit reached (512 unique patterns).');
    }
    const engineRules = [...expanded].map(([pattern, rule]) => toEngineRule(rule, pattern));
    const previous = new Map([...expanded.keys()].map(pattern => [pattern, registeredRules.get(pattern)]));
    const applied: NavigationEngine[] = [];
    try {
      for (const engine of engineStack) {
        for (const rule of expanded.values()) {
          if (rule.fallback !== undefined && !engine.resolve(rule.fallback)) {
            throw new TypeError('Navigo route rule fallback is invalid for an active engine.');
          }
        }
        engine.registerRules(engineRules);
        applied.push(engine);
      }
    } catch (error) {
      for (const engine of applied) {
        for (const pattern of expanded.keys()) {
          const prior = previous.get(pattern);
          if (prior) engine.registerRule(toEngineRule(prior, pattern));
          else engine.unregisterRule(pattern);
        }
      }
      throw error;
    }
    getCore().registerRules(rules);
    if (typeof window !== 'undefined' || engineStack.length > 0) {
      for (const [pattern, rule] of expanded) registeredRules.set(pattern, rule);
    }
  },

  /**
   * Unregisters an existing route security rule.
   */
  unregisterRule(pattern: string): void {
    getCore().unregisterRule(pattern);
    registeredRules.delete(pattern);
    for (const engine of engineStack) engine.unregisterRule(pattern);
  },

  /**
   * Clears all registered security rules.
   */
  clearRules(): void {
    getCore().clearRules();
    registeredRules.clear();
    for (const engine of engineStack) engine.clearRules();
  },

  // ── Performance & Speculation (Zero-Latency Navigation) ────────────────────

  /**
   * Speculatively prefetches a route ahead of user interaction for instant loading.
   * Respects browser Data-Saver mode and slow 2G connections automatically.
   * Capped at `prefetchMaxEntries` to avoid memory leaks.
   *
   * @param url - Destination path or URL to prefetch.
   * @param eagerness - Prefetch eagerness level ('immediate' | 'moderate' | 'conservative').
   *
   * @example
   * ```ts
   * // Prefetch on hover or predictive intent
   * Navigo.prefetch('/dashboard', 'moderate');
   * ```
   */
  prefetch(
    url: string,
    eagerness: 'immediate' | 'moderate' | 'conservative' = 'moderate',
  ): void {
    if (!activeEngine?.prefetch(url)) getCore().prefetch(url, eagerness);
  },

  // ── Route Patterns, Query & Breadcrumbs ────────────────────────────────────

  /**
   * Matches a route path against a pattern with named parameters.
   *
   * @param pattern - Parameterized pattern (e.g. '/user/:id/posts/:slug').
   * @param path - Current pathname to test.
   * @returns Object with `matches` boolean and extracted `params` map.
   * @example
   * ```ts
   * const { matches, params } = Navigo.match('/tools/:toolId', '/tools/composer');
   * if (matches) {
   *   console.log(params.toolId); // 'composer'
   * }
   * ```
   */
  match(
    pattern: string,
    path: string,
  ): { matches: boolean; params: RouteParams } {
    return matchRoutePattern(pattern, path);
  },

  /**
   * Serializes a query parameters object into an SEO-friendly URL query string.
   * Handles nested arrays, boolean flags, numbers, and null/undefined omissions.
   *
   * @param params - Query parameters object.
   * @returns Formatted query string with leading '?' or empty string.
   * @example
   * ```ts
   * const qs = Navigo.buildQuery({ q: 'ai search', tag: ['tech', 'web'], page: 1 });
   * // '?q=ai+search&tag=tech&tag=web&page=1'
   * ```
   */
  buildQuery(params: QueryParams): string {
    return buildQueryString(params);
  },

  /**
   * Generates hierarchical breadcrumbs with customizable display labels.
   *
   * @param pathname - The current URL pathname to segment.
   * @param labels - Optional dictionary of segment overrides (e.g. { 'tools': 'Utility Suite' }).
   * @returns Array of NavigoBreadcrumb objects.
   * @example
   * ```ts
   * const crumbs = Navigo.breadcrumbs('/tools/text-editor/settings', {
   *   tools: 'Creative Tools',
   *   'text-editor': 'Smart Text Editor',
   * });
   * ```
   */
  breadcrumbs(
    pathname: string,
    labels?: Record<string, string>,
  ): NavigoBreadcrumb[] {
    return getCore().generateBreadcrumbs(pathname, labels);
  },

  // ── Interceptors & Cross-Tab Sync ──────────────────────────────────────────

  /**
   * Registers a global navigation guard before navigation occurs.
   * Return `false` to cancel navigation.
   *
   * @param hook - Callback executed with target and source URLs.
   * @returns Unsubscribe function to remove hook.
   * @example
   * ```ts
   * const unsubscribe = Navigo.beforeEach((to, from) => {
   *   if (hasUnsavedChanges && !confirm('Discard changes?')) {
   *     return false; // Cancels navigation
   *   }
   * });
   * ```
   */
  beforeEach(
    hook: (
      to: string,
      from: string,
      options?: NavigationOptions,
    ) => void | boolean | Promise<void | boolean>,
  ): () => void {
    const offLegacy = getCore().beforeEach(hook);
    beforeHooks.add(hook);
    for (const engine of engineStack) installHooks(engine);
    return () => {
      offLegacy();
      beforeHooks.delete(hook);
      removeHookFromEngines(hook, beforeHookUnsubs);
    };
  },

  /**
   * Registers a navigation hook after navigation has completed.
   *
   * @param hook - Callback executed after successful navigation.
   * @returns Unsubscribe function to remove hook.
   * @example
   * ```ts
   * Navigo.afterEach((to, from) => {
   *   analytics.pageView({ page: to });
   * });
   * ```
   */
  afterEach(
    hook: (
      to: string,
      from: string,
      options?: NavigationOptions,
    ) => void | Promise<void>,
  ): () => void {
    const offLegacy = getCore().afterEach(hook);
    afterHooks.add(hook);
    for (const engine of engineStack) installHooks(engine);
    return () => {
      offLegacy();
      afterHooks.delete(hook);
      removeHookFromEngines(hook, afterHookUnsubs);
    };
  },

  /**
   * Installs the isolated package engine used by the compatibility facade.
   * Provider cleanup must pass the same instance so a newer provider is not cleared.
   */
  setEngine(engine: NavigationEngine | null, expected?: NavigationEngine): void {
    if (expected) {
      const index = engineStack.lastIndexOf(expected);
      if (index < 0) return;
      engineStack.splice(index, 1);
      if (!engineStack.includes(expected)) removeEngineHooks(expected);
    } else if (!engine) {
      for (const existing of engineStack) removeEngineHooks(existing);
      engineStack.length = 0;
    }

    if (engine) {
      const existingIndex = engineStack.indexOf(engine);
      if (existingIndex >= 0) engineStack.splice(existingIndex, 1);
      engineStack.push(engine);
      installEngineState(engine);
    }
    activeEngine = engineStack.at(-1) ?? null;
  },

  /** Returns the active isolated engine, if a provider has installed one. */
  getEngine(): NavigationEngine | null {
    return activeEngine;
  },

  /**
   * Replaces the active engine's host router adapter without replacing its
   * route policies, hooks, history or navigation subscribers.
   */
  setEngineAdapter(adapter: NavigationAdapter | null): void {
    if (!activeEngine) {
      throw new Error('Navigo engine is not installed. Mount NavigoProvider before replacing its adapter.');
    }
    activeEngine.setAdapter(adapter ?? undefined);
  },

  /**
   * Registers a client router adapter (Next.js useRouter, React Router, TanStack Router).
   */
  setAdapter(adapter: NavigoRouterAdapter | null): void {
    getCore().setAdapter(adapter);
  },

  /**
   * Retrieves the currently active client router adapter.
   */
  getAdapter(): NavigoRouterAdapter | null {
    return getCore().getAdapter();
  },

  /**
   * Multi-purpose broadcast emitter: sends events, auth updates, or keyed state across tabs and local components.
   * Scoped strictly to the same origin.
   *
   * @example
   * ```ts
   * // Broadcast a URL redirect
   * Navigo.broadcast('/login');
   *
   * // Broadcast a state change
   * Navigo.broadcast('profile:update', { displayName: 'Alex' }, { key: 'displayName' });
   * ```
   */
  broadcast<T = any>(
    actionOrPayload: string | Partial<BroadcastPayload<T>>,
    data?: T,
    options?: { key?: string; fromRoute?: string },
  ): void {
    getCore().broadcast(actionOrPayload, data, options);
  },

  /**
   * Listens for cross-tab or local broadcasts matching optional filter criteria.
   *
   * @param filter - Action name, key, or BroadcastFilter criteria
   * @param callback - Message listener callback
   * @returns Unsubscribe cleanup function
   * @example
   * ```ts
   * const unsubscribe = Navigo.onBroadcast('AUTH_CHANGE', (msg) => {
   *   console.log('Auth changed:', msg.data);
   * });
   * ```
   */
  onBroadcast<T = any>(
    filter: string | BroadcastFilter,
    callback: (message: BroadcastPayload<T>) => void,
  ): () => void {
    return getCore().onBroadcast(filter, callback);
  },

  /**
   * Convenience helper to broadcast authentication status changes (login / logout).
   *
   * @param state - 'logged_in' | 'logged_out'
   */
  broadcastAuth(state: 'logged_in' | 'logged_out'): void {
    getCore().broadcastAuth(state);
  },

  /**
   * Cleans outdated temporary storage items and expired form state older than 24 hours.
   */
  cleanupStaleData(): void {
    getCore().cleanupStaleData();
  },

};

export default Navigo;
