/**
 * Navigo Core - Ultra-Fast Zero-Dependency Universal Routing & Security Engine
 *
 * Universal, 100% framework-agnostic client engine.
 * Designed to power routing and security in ANY web application (Next.js, React, Vite, Remix, Vue, Vanilla).
 *
 * Key Capabilities:
 * - Smart Origin Tracking & Auto-Resume ("Return where you came from")
 * - Form Input Progress Recovery & State Preservation (safe, opt-in, auto-clearing)
 * - Last Location Tracking (opt-in restoration of last visited URL)
 * - Session-scoped storage with bounded in-memory fallback
 * - Conditional, Leak-Free Fallbacks (Never writes duplicate tiers simultaneously)
 * - Data-Saver & Slow-Network-Aware Speculative Prefetching (LRU capped, no lag)
 * - Pattern-Based Secure Route Guards (bulk, wildcard, params, async)
 * - Multi-Purpose Cross-Tab Broadcast Engine (Auth, State Sync, Keyed Data)
 * - Universal Router Adapter with Instant Fallback to Window Location
 * - Internal Session History Stack (prevents accidental website exit)
 * - Anti-Open Redirect & Parameter Tampering Defenses
 *
 * @packageDocumentation
 */

import {
  appendQueryParams as appendNavigoQueryParams,
  buildQueryString as buildNavigoQueryString,
  matchRoutePattern as matchNavigoRoutePattern,
  resolveSafeUrl as resolveNavigoSafeUrl,
} from '@ping-world/navigo';

import type {
  BroadcastFilter,
  BroadcastPayload,
  FormStateRecord,
  LastLocationRecord,
  NavigoBreadcrumb,
  NavigoConfig,
  NavigoRouterAdapter,
  NavigationHook,
  NavigationOptions,
  NavigationTarget,
  PreservedFormState,
  QueryParams,
  RouteParams,
  SecureRouteRule,
} from './types';

/**
 * Storage tier types supported by SafeStorage.
 */
/**
 * Conservative field-name heuristics for data that must never be preserved.
 * Applications can extend this list and mark individual controls with
 * data-navigo-ignore/data-sensitive for domain-specific private values.
 */
const SENSITIVE_INPUT_REGEXES: RegExp[] = [
  /password|(?:^|[_-])pass(?:$|[_-])/i,
  /secret/i,
  /token/i,
  /api[-_]?key/i,
  /credit[-_]?card/i,
  /cc[-_]?number/i,
  /cvv|cvc/i,
  /ssn|national[-_]?id/i,
  /\bpin\b|pin(?:code|number)/i,
  /auth[-_]?code/i,
  /one[-_]?time[-_]?code|otp/i,
];

/**
 * Session-scoped storage with an in-memory fallback.
 *
 * Navigo deliberately does not fall back to localStorage, cookies or window.name:
 * those stores can expose preserved form values to longer-lived sessions, scripts,
 * or later navigations. If sessionStorage is unavailable or quota-limited, data
 * remains in this tab's memory and is lost on reload rather than being persisted
 * through a less private channel.
 */
class SafeStorage {
  private memory = new Map<string, string>();
  private session: Storage | null | undefined;
  private readonly maxMemoryEntries = 128;
  private readonly maxMemoryValueLength = 256 * 1024;

  /**
   * Resolve sessionStorage once, using a guarded write/remove probe. Browser
   * privacy settings and sandboxed documents can throw even when the property
   * exists, so every access remains protected.
   */
  private getSessionStorage(): Storage | null {
    if (this.session !== undefined) return this.session;
    if (typeof window === 'undefined') {
      this.session = null;
      return null;
    }

    try {
      const storage = window.sessionStorage;
      const probe = '__navigo_storage_probe__';
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      this.session = storage;
    } catch {
      this.session = null;
    }
    return this.session;
  }

  /** Read from session storage, falling back to memory after any storage failure. */
  public getItem(key: string): string | null {
    const storage = this.getSessionStorage();
    if (storage) {
      try {
        return storage.getItem(key);
      } catch {
        this.session = null;
      }
    }
    const value = this.memory.get(key);
    if (value === undefined) return null;
    this.memory.delete(key);
    this.memory.set(key, value);
    return value;
  }

  /** Write once to session storage, or to memory if the browser rejects the write. */
  public setItem(key: string, value: string): void {
    const storage = this.getSessionStorage();
    if (storage) {
      try {
        storage.setItem(key, value);
        this.memory.delete(key);
        return;
      } catch {
        this.session = null;
      }
    }
    if (!key || key.length > 512 || typeof value !== 'string' || value.length > this.maxMemoryValueLength) return;
    this.memory.delete(key);
    if (this.memory.size >= this.maxMemoryEntries) {
      const oldest = this.memory.keys().next().value as string | undefined;
      if (oldest !== undefined) this.memory.delete(oldest);
    }
    this.memory.set(key, value);
  }

  /** Remove from both possible locations so a prior fallback value cannot reappear. */
  public removeItem(key: string): void {
    const storage = this.getSessionStorage();
    if (storage) {
      try {
        storage.removeItem(key);
      } catch {
        this.session = null;
      }
    }
    this.memory.delete(key);
  }
}

export class NavigoCore {
  private static instance: NavigoCore | null = null;
  private config: Required<NavigoConfig>;
  private storage: SafeStorage;
  private secureRules: Map<string, SecureRouteRule> = new Map();
  private beforeHooks: Set<NavigationHook> = new Set();
  private afterHooks: Set<NavigationHook> = new Set();
  private broadcastListeners: Set<(payload: BroadcastPayload) => void> = new Set();
  private historyStack: string[] = [];
  private prefetchedUrls: Set<string> = new Set();
  private prefetchedQueue: string[] = [];
  private prefetchedNodes: Map<string, HTMLElement> = new Map();
  private broadcastChannel: BroadcastChannel | null = null;
  private broadcastSequence = 0;
  private broadcastCleanupTimers = new Set<ReturnType<typeof setTimeout>>();
  private broadcastStorageKeys = new Set<string>();
  private storageListener: ((event: StorageEvent) => void) | null = null;
  private popStateListener: (() => void) | null = null;
  private tabId: string;
  private routerAdapter: NavigoRouterAdapter | null = null;
  private disposed = false;

  private constructor(customConfig: NavigoConfig = {}) {
    this.tabId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2, 10);

    this.storage = new SafeStorage();

    this.config = {
      defaultLoginRoute: customConfig.defaultLoginRoute || '/login',
      defaultRegisterRoute: customConfig.defaultRegisterRoute || '/register',
      defaultHomeRoute: customConfig.defaultHomeRoute || '/',
      basePath: customConfig.basePath || '/',
      authRoutes: customConfig.authRoutes || ['/login', '/register', '/reset-password'],
      storagePrefix: customConfig.storagePrefix || 'navigo_',
      maxStackDepth: Number.isFinite(customConfig.maxStackDepth) ? Math.min(500, Math.max(1, Math.floor(customConfig.maxStackDepth!))) : 50,
      enableCrossTabSync: customConfig.enableCrossTabSync !== false,
      enableSpeculationRules: customConfig.enableSpeculationRules !== false,
      prefetchDataSaverAware: customConfig.prefetchDataSaverAware !== false,
      prefetchMaxEntries: Number.isFinite(customConfig.prefetchMaxEntries) ? Math.min(100, Math.max(0, Math.floor(customConfig.prefetchMaxEntries!))) : 50,
      rememberLastLocation: customConfig.rememberLastLocation === true,
      lastLocationStorageKey: customConfig.lastLocationStorageKey || 'navigo_last_loc',
      preserveFormInputs: customConfig.preserveFormInputs === true,
      formStateStorageKey: customConfig.formStateStorageKey || 'navigo_form_state',
      sensitiveInputPatterns: customConfig.sensitiveInputPatterns || SENSITIVE_INPUT_REGEXES,
      siteDomain:
        customConfig.siteDomain ||
        (typeof window !== 'undefined' ? window.location.origin : 'https://example.com'),
    };

    this.configure(customConfig);

    if(typeof window !== 'undefined') {
      this.initHistoryTracker();
      if(this.config.enableCrossTabSync) {
        this.initCrossTabSync();
      }
      if(this.config.rememberLastLocation) {
        this.trackLastLocation();
      }
      this.cleanupStaleData();
      this.captureInitialReferrer();
    }
  }

  /**
   * Returns the compatibility singleton. Prefer create() for isolated runtimes.
   */
  public static getInstance(customConfig?: NavigoConfig): NavigoCore {
    // Never retain request-specific state in a process-wide server singleton.
    // Client-side callers still share the compatibility singleton per tab.
    if (typeof window === 'undefined') return new NavigoCore(customConfig);
    if (!NavigoCore.instance || NavigoCore.instance.disposed) NavigoCore.instance = new NavigoCore(customConfig);
    else if (customConfig) NavigoCore.instance.configure(customConfig);
    return NavigoCore.instance;
  }

  /** Creates an isolated runtime for tests, micro-frontends and embedded apps. */
  public static create(customConfig: NavigoConfig = {}): NavigoCore {
    return new NavigoCore(customConfig);
  }

  /** Disposes and resets the compatibility singleton. */
  public static resetInstance(): void {
    NavigoCore.instance?.dispose();
    NavigoCore.instance = null;
  }

  /**
   * Applies validated runtime configuration while preserving safe defaults.
   * Numeric limits are bounded so accidental or hostile values cannot create
   * unbounded history or prefetch state.
   */
  public configure(customConfig: Partial<NavigoConfig>): void {
    const merged = { ...this.config, ...customConfig };
    const normalizePath = (value: unknown, fallback: string): string => {
      if (typeof value !== 'string') return fallback;
      const path = value.trim();
      if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        path.includes(String.fromCharCode(92)) ||
        Array.from(path).some((character) => {
          const code = character.charCodeAt(0);
          return code <= 0x1f || code === 0x7f;
        })
      ) return fallback;
      return path;
    };
    const normalizeBasePath = (value: unknown): string => {
      if (
        typeof value !== 'string' ||
        !value.startsWith('/') ||
        value.startsWith('//') ||
        value.includes('?') ||
        value.includes('#') ||
        value.includes(String.fromCharCode(92)) ||
        value.includes('%') ||
        Array.from(value).some((character) => {
          const code = character.charCodeAt(0);
          return code <= 0x1f || code === 0x7f;
        }) ||
        value.split('/').some(segment => segment === '.' || segment === '..')
      ) return '/';
      const normalized = '/' + value.split('/').filter(Boolean).join('/');
      return normalized === '/' || !normalized.endsWith('/')
        ? normalized
        : normalized.slice(0, -1);
    };
    const maxStackDepth = Number.isFinite(merged.maxStackDepth)
      ? Math.min(500, Math.max(1, Math.floor(merged.maxStackDepth)))
      : 50;
    const prefetchMaxEntries = Number.isFinite(merged.prefetchMaxEntries)
      ? Math.min(100, Math.max(0, Math.floor(merged.prefetchMaxEntries)))
      : 50;
    const authRoutes = Array.isArray(merged.authRoutes)
      ? merged.authRoutes
          .filter((route): route is string => typeof route === 'string' && route.startsWith('/') && !route.startsWith('//'))
          .map((route) => {
            let normalized = route;
            while (normalized.length > 1 && normalized.endsWith('/')) normalized = normalized.slice(0, -1);
            return normalized;
          })
      : ['/login', '/register', '/reset-password'];
    const sensitiveInputPatterns = Array.isArray(merged.sensitiveInputPatterns)
      ? merged.sensitiveInputPatterns.filter((pattern): pattern is RegExp => pattern instanceof RegExp)
      : SENSITIVE_INPUT_REGEXES;

    let siteDomain = 'https://example.com';
    try {
      const candidate = new URL(typeof merged.siteDomain === 'string' ? merged.siteDomain : siteDomain);
      if (
        (candidate.protocol === 'http:' || candidate.protocol === 'https:') &&
        !candidate.username &&
        !candidate.password
      ) siteDomain = candidate.origin;
    } catch {
      // Keep the safe default for malformed site domains.
    }

    const safeKey = (value: unknown, fallback: string) =>
      typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) ? value : fallback;

    this.config = {
      ...merged,
      defaultLoginRoute: normalizePath(merged.defaultLoginRoute, '/login'),
      defaultRegisterRoute: normalizePath(merged.defaultRegisterRoute, '/register'),
      defaultHomeRoute: normalizePath(merged.defaultHomeRoute, '/'),
      basePath: normalizeBasePath(merged.basePath),
      maxStackDepth,
      prefetchMaxEntries,
      authRoutes,
      sensitiveInputPatterns,
      storagePrefix: safeKey(merged.storagePrefix, 'navigo_'),
      lastLocationStorageKey: safeKey(merged.lastLocationStorageKey, 'navigo_last_loc'),
      formStateStorageKey: safeKey(merged.formStateStorageKey, 'navigo_form_state'),
      siteDomain,
    };
  }

  /**
   * Returns a defensive snapshot so callers cannot mutate the live config arrays.
   */
  public getConfig(): Readonly<Required<NavigoConfig>> {
    return Object.freeze({
      ...this.config,
      authRoutes: [...this.config.authRoutes],
      sensitiveInputPatterns: this.config.sensitiveInputPatterns.map(
        (pattern) => new RegExp(pattern.source, pattern.flags)
      ),
    });
  }


  /**
   * Registers a client router adapter (Next.js useRouter, React Router, etc.).
   */
  /**
   * Releases listeners, channels and speculative DOM nodes owned by this
   * runtime. Session snapshots are retained for same-tab recovery.
   */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.broadcastChannel?.close();
    this.broadcastChannel = null;
    for (const timer of this.broadcastCleanupTimers) clearTimeout(timer);
    this.broadcastCleanupTimers.clear();
    if (typeof window !== 'undefined') {
      for (const key of this.broadcastStorageKeys) {
        try { window.localStorage.removeItem(key); } catch { /* best-effort */ }
      }
    }
    this.broadcastStorageKeys.clear();
    if (typeof window !== 'undefined') {
      if (this.storageListener) window.removeEventListener('storage', this.storageListener);
      if (this.popStateListener) window.removeEventListener('popstate', this.popStateListener);
    }
    this.storageListener = null;
    this.popStateListener = null;
    for (const node of this.prefetchedNodes.values()) node.remove();
    this.prefetchedNodes.clear();
    this.prefetchedQueue = [];
    this.prefetchedUrls.clear();
    this.broadcastListeners.clear();
    this.beforeHooks.clear();
    this.afterHooks.clear();
    this.secureRules.clear();
    this.routerAdapter = null;
  }

  public setAdapter (adapter: NavigoRouterAdapter | null): void {
    this.routerAdapter = adapter;
  }

  public getAdapter (): NavigoRouterAdapter | null {
    return this.routerAdapter;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. URL SANITIZATION (Open-Redirect & Security Defense)
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Normalizes a navigation target to a same-origin path. External origins,
   * credentials, unsafe protocols, control characters and ambiguous backslash
   * forms are rejected consistently in browser and server runtimes.
   */
  public sanitizeUrl(url: NavigationTarget): string {
    const fallback = this.config.defaultHomeRoute || '/';
    const baseOrigin =
      typeof window !== 'undefined'
        ? window.location.origin
        : new URL(this.config.siteDomain || 'https://example.com').origin;
    return resolveNavigoSafeUrl(url, baseOrigin) || fallback;
  }

  /**
   * Validates a resume destination and removes authentication material from both
   * query and fragment parameters before anything is persisted.
   */
  private sanitizeResumeTarget(target: NavigationTarget): string | null {
    const baseOrigin = typeof window !== 'undefined'
      ? window.location.origin
      : new URL(this.config.siteDomain || 'https://example.com').origin;
    const safe = resolveNavigoSafeUrl(target, baseOrigin);
    if (!safe) return null;

    try {
      const url = new URL(safe, baseOrigin);
      const sensitive = /(?:token|secret|password|passwd|authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|otp|one[_-]?time[_-]?code|api[_-]?key|client[_-]?secret|session|state|signature|credential|^code$|^pin$)/i;
      for (const key of [...url.searchParams.keys()]) {
        if (sensitive.test(key)) url.searchParams.delete(key);
      }
      if (url.hash.includes('=')) {
        const fragment = url.hash.slice(1);
        const separator = fragment.indexOf('?');
        const params = new URLSearchParams(separator >= 0 ? fragment.slice(separator + 1) : fragment);
        let changed = false;
        for (const key of [...params.keys()]) {
          if (sensitive.test(key)) { params.delete(key); changed = true; }
        }
        if (changed) {
          const remaining = params.toString();
          const fragmentPrefix = separator >= 0 ? fragment.slice(0, separator) : '';
          url.hash = fragmentPrefix
            ? `${fragmentPrefix}${remaining ? `?${remaining}` : ''}`
            : remaining;
        }
      }
      return url.pathname + url.search + url.hash;
    } catch {
      return null;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. SMART ORIGIN TRACKING & AUTO-RESUME
  // ─────────────────────────────────────────────────────────────────────────────

  private get originKey (): string {
    // Stores a JSON‑encoded array of origin paths; the most recent entry is used for resume.
    return `${this.config.storagePrefix}origin_stack`;
  }

  /**
   * Auto-captures referrer when landing on an auth page without an existing saved origin.
   */
  private captureInitialReferrer (): void {
    if(typeof window === 'undefined') return;
    const path = window.location.pathname;
    const isAuth = this.config.authRoutes.some((route) => path === route || path.startsWith(`${route}/`));

    if(isAuth && !this.storage.getItem(this.originKey)) {
      // 1. Check query parameter returnTo / from / redirect
      const params = new URLSearchParams(window.location.search);
      const queryTarget = params.get('returnTo') || params.get('from') || params.get('redirect');
      if(queryTarget) {
        this.saveOrigin(queryTarget);
        return;
      }

      // 2. Check same-origin document.referrer
      if(document.referrer) {
        try {
          const ref = new URL(document.referrer);
          if(ref.origin === window.location.origin) {
            const isRefAuth = this.config.authRoutes.some(
              (route) => ref.pathname === route || ref.pathname.startsWith(`${route}/`)
            );
            if(!isRefAuth) {
              this.saveOrigin(`${ref.pathname}${ref.search}${ref.hash}`);
            }
          }
        } catch { }
      }
    }
  }

  /**
   * Saves the current page as the resume target in safe storage.
   *
   * @param customOrigin - Optional specific path/URL to save.
   */
  public saveOrigin(customOrigin?: string): void {
    if (typeof window === 'undefined') return;
    const target = customOrigin ?? `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const sanitized = this.sanitizeResumeTarget(target);
    if (!sanitized) return;
    const pathname = new URL(sanitized, window.location.origin).pathname;
    const isAuthRoute = this.config.authRoutes.some(route =>
      pathname === route || pathname.startsWith(`${route}/`)
    );
    if (isAuthRoute) return;
    this.pushOrigin(sanitized);
  }

  /**
   * Resolves the last safe same-origin return target from storage, URL hints or
   * the document referrer. Credentials and authentication query values are stripped.
   */
  public getOrigin(fallback?: string): string {
    const defaultFallback = this.sanitizeResumeTarget(fallback || this.config.defaultHomeRoute) ??
      this.sanitizeUrl(this.config.defaultHomeRoute);
    const isAuthPath = (path: string) =>
      this.config.authRoutes.some(route => path === route || path.startsWith(`${route}/`));

    const stored = this.storage.getItem(this.originKey);
    if (stored) {
      try {
        const stack: unknown = JSON.parse(stored);
        if (Array.isArray(stack)) {
          for (let index = stack.length - 1; index >= 0; index--) {
            const candidate = stack[index];
            if (typeof candidate !== 'string') continue;
            const sanitized = this.sanitizeResumeTarget(candidate);
            if (!sanitized) continue;
            const pathname = new URL(sanitized, typeof window !== 'undefined' ? window.location.origin : this.config.siteDomain).pathname;
            if (!isAuthPath(pathname)) return sanitized;
          }
        } else {
          this.storage.removeItem(this.originKey);
        }
      } catch {
        this.storage.removeItem(this.originKey);
      }
    }

    if (typeof window === 'undefined' || typeof document === 'undefined') return defaultFallback;

    const params = new URLSearchParams(window.location.search);
    const queryTarget = params.get('returnTo') || params.get('from') || params.get('redirect');
    if (queryTarget) {
      const sanitized = this.sanitizeResumeTarget(queryTarget);
      if (sanitized && !isAuthPath(new URL(sanitized, window.location.origin).pathname)) return sanitized;
    }

    if (document.referrer) {
      try {
        const ref = new URL(document.referrer);
        if (ref.origin === window.location.origin && !isAuthPath(ref.pathname)) {
          const sanitized = this.sanitizeResumeTarget(`${ref.pathname}${ref.search}${ref.hash}`);
          if (sanitized) return sanitized;
        }
      } catch {
        // Ignore malformed or cross-origin referrers.
      }
    }
    return defaultFallback;
  }

  public clearOrigin (): void {
    this.storage.removeItem(this.originKey);
  }

  /**
   * Resumes navigation back to where the user came from.
   * Automatically clears stored origin once consumed to prevent repeated loops.
   *
   * @param fallback - Fallback route if no origin is found
   * @param options - Additional navigation options
   */
  public async resume (fallback?: string, options: NavigationOptions = {}): Promise<void> {
    const target = this.getOrigin(fallback);
    // Keep the saved origin if navigation is blocked or the adapter fails.
    const resumed = await this.navigate(target, { ...options, replace: true });
    if (resumed) this.popOrigin();
    // Form snapshots are keyed to the destination route and should be restored
    // by that page after it has mounted.
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. FORM INPUT PROGRESS PRESERVATION & RECOVERY (Opt-in)
  // ─────────────────────────────────────────────────────────────────────────────

  private get formStateKey (): string {
    const path = typeof window !== 'undefined' ? window.location.pathname : '/';
    return `${this.config.storagePrefix}${this.config.formStateStorageKey}_${encodeURIComponent(path)}`;
  }

  /**
   * Determines whether a form control is too sensitive or unsuitable for
   * automatic progress preservation. This is a convenience feature, not a
   * secure vault; applications should still opt out fields containing private
   * or regulated information with data-navigo-ignore.
   */
  private isSensitiveInput(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): boolean {
    const type = (el as HTMLInputElement).type?.toLowerCase() || '';
    if (
      type === 'password' ||
      type === 'file' ||
      type === 'hidden' ||
      type === 'submit' ||
      type === 'reset' ||
      type === 'button' ||
      type === 'image'
    ) return true;

    const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase();
    if (
      autocomplete === 'new-password' ||
      autocomplete === 'current-password' ||
      autocomplete === 'one-time-code' ||
      autocomplete === 'cc-number' ||
      autocomplete === 'cc-csc' ||
      autocomplete === 'cc-exp' ||
      autocomplete === 'cc-exp-month' ||
      autocomplete === 'cc-exp-year' ||
      autocomplete === 'transaction-amount'
    ) return true;

    if (
      el.hasAttribute('data-navigo-ignore') ||
      el.hasAttribute('data-private') ||
      el.hasAttribute('data-sensitive')
    ) return true;

    const identifier = `${el.id} ${el.name} ${el.getAttribute('data-navigo-id') || ''} ${autocomplete}`;
    for (const pattern of this.config.sensitiveInputPatterns) {
      // Global/sticky RegExp instances mutate lastIndex; reset to make checks deterministic.
      pattern.lastIndex = 0;
      if (pattern.test(identifier)) return true;
    }
    return false;
  }

  /**
   * Resolve a form root without allowing malformed selectors or non-browser
   * runtimes to throw through the public API.
   */
  private resolveFormRoot(target?: string | HTMLElement): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    if (typeof target === 'string') {
      try { return document.querySelector<HTMLElement>(target); }
      catch { return null; }
    }
    if (target && typeof target === 'object' &&
        (target as HTMLElement).nodeType === 1 &&
        typeof (target as HTMLElement).querySelectorAll === 'function') {
      return target;
    }
    return document.body || null;
  }

  private isSafeFormFieldKey(key: string): boolean {
    return Boolean(
      key && key.length <= 256 &&
      !['__proto__', 'prototype', 'constructor'].includes(key) &&
      !/[\u0000-\u001f\u007f]/.test(key)
    );
  }

  /**
   * Captures a bounded, one-tab form snapshot. Credentials, hidden fields,
   * files and explicitly private controls are excluded. Duplicate ordinary
   * identifiers are ignored because restoring them would be ambiguous.
   */
  public saveFormState(target?: string | HTMLElement): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const root = this.resolveFormRoot(target);
    if (!root) return false;

    const controls = Array.from(
      root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select')
    ).filter(el => {
      if (this.isSensitiveInput(el) || el.disabled) return false;
      const key = el.getAttribute('data-navigo-id') || el.id || el.name;
      return this.isSafeFormFieldKey(key);
    });

    const groups = new Map<string, Array<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>>();
    for (const el of controls) {
      const key = el.getAttribute('data-navigo-id') || el.id || el.name;
      const group = groups.get(key) || [];
      group.push(el);
      groups.set(key, group);
    }

    const fields = Object.create(null) as FormStateRecord;
    for (const [key, group] of groups) {
      const first = group[0];
      if (!first) continue;
      const isInput = first.tagName.toLowerCase() === 'input';
      const firstInput = first as HTMLInputElement;

      if (isInput && firstInput.type === 'radio') {
        const selected = group.find(el =>
          el.tagName.toLowerCase() === 'input' &&
          (el as HTMLInputElement).type === 'radio' &&
          (el as HTMLInputElement).checked
        ) as HTMLInputElement | undefined;
        if (selected) fields[key] = selected.value;
        continue;
      }

      if (isInput && firstInput.type === 'checkbox') {
        const checkboxes = group.filter(el =>
          el.tagName.toLowerCase() === 'input' && (el as HTMLInputElement).type === 'checkbox'
        ) as HTMLInputElement[];
        if (checkboxes.length === 1) fields[key] = checkboxes[0]!.checked;
        else fields[key] = checkboxes.filter(el => el.checked).map(el => el.value);
        continue;
      }

      if (group.length !== 1) continue;
      if (isInput || first.tagName.toLowerCase() === 'textarea') {
        fields[key] = (first as HTMLInputElement | HTMLTextAreaElement).value;
      } else if (first.tagName.toLowerCase() === 'select') {
        const select = first as HTMLSelectElement;
        fields[key] = select.multiple
          ? Array.from(select.selectedOptions).map(option => option.value)
          : select.value;
      }
    }

    if (Object.keys(fields).length === 0) {
      this.clearFormState();
      return false;
    }

    const record: PreservedFormState = {
      route: window.location.pathname,
      timestamp: Date.now(),
      fields,
    };
    let serialized: string;
    try { serialized = JSON.stringify(record); }
    catch { this.clearFormState(); return false; }
    if (serialized.length > 32 * 1024) {
      this.clearFormState();
      return false;
    }
    this.storage.setItem(this.formStateKey, serialized);
    return true;
  }

  /**
   * Restores a valid route-bound snapshot into matching controls. Invalid,
   * stale or cross-route records are discarded; unmatched fields remain
   * bounded for delayed form rendering.
   */
  public restoreFormState(target?: string | HTMLElement): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const raw = this.storage.getItem(this.formStateKey);
    if (!raw) return false;
    if (raw.length > 32 * 1024) { this.clearFormState(); return false; }

    let record: PreservedFormState;
    try { record = JSON.parse(raw) as PreservedFormState; }
    catch { this.clearFormState(); return false; }

    const now = Date.now();
    if (
      !record || record.route !== window.location.pathname ||
      !Number.isFinite(record.timestamp) || record.timestamp > now + 60_000 ||
      now - record.timestamp > 24 * 60 * 60 * 1000 ||
      !record.fields || typeof record.fields !== 'object' || Array.isArray(record.fields)
    ) {
      this.clearFormState();
      return false;
    }

    const root = this.resolveFormRoot(target);
    if (!root) return false;
    const controls = Array.from(
      root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select')
    );
    const remaining = Object.create(null) as FormStateRecord;
    let restoredCount = 0;

    const dispatchControlEvents = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => {
      const EventConstructor = el.ownerDocument.defaultView?.Event;
      if (!EventConstructor) return;
      el.dispatchEvent(new EventConstructor('input', { bubbles: true }));
      el.dispatchEvent(new EventConstructor('change', { bubbles: true }));
    };
    const setValue = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) => {
      const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
      if (descriptor?.set) descriptor.set.call(el, value);
      else el.value = value;
    };

    for (const [key, value] of Object.entries(record.fields)) {
      if (!this.isSafeFormFieldKey(key)) continue;
      const matching = controls.filter(el => {
        if (this.isSensitiveInput(el) || el.disabled) return false;
        return el.getAttribute('data-navigo-id') === key || el.id === key || el.name === key;
      });
      if (matching.length === 0) { remaining[key] = value; continue; }

      const first = matching[0]!;
      const firstIsInput = first.tagName.toLowerCase() === 'input';
      const firstInput = first as HTMLInputElement;

      if (firstIsInput && firstInput.type === 'radio') {
        if (typeof value !== 'string') { remaining[key] = value; continue; }
        const radios = matching.filter(el =>
          el.tagName.toLowerCase() === 'input' && (el as HTMLInputElement).type === 'radio'
        ) as HTMLInputElement[];
        const selected = radios.find(el => el.value === value);
        if (!selected) { remaining[key] = value; continue; }
        for (const radio of radios) radio.checked = radio === selected;
        radios.forEach(dispatchControlEvents);
        restoredCount++;
        continue;
      }

      if (firstIsInput && firstInput.type === 'checkbox') {
        const checkboxes = matching.filter(el =>
          el.tagName.toLowerCase() === 'input' && (el as HTMLInputElement).type === 'checkbox'
        ) as HTMLInputElement[];
        if (typeof value === 'boolean' && checkboxes.length === 1) {
          checkboxes[0]!.checked = value;
        } else if (Array.isArray(value) && value.every(item => typeof item === 'string')) {
          for (const checkbox of checkboxes) checkbox.checked = value.includes(checkbox.value);
        } else { remaining[key] = value; continue; }
        checkboxes.forEach(dispatchControlEvents);
        restoredCount++;
        continue;
      }

      if (matching.length !== 1) { remaining[key] = value; continue; }
      if (first.tagName.toLowerCase() === 'select' &&
          (first as HTMLSelectElement).multiple && Array.isArray(value) &&
          value.every(item => typeof item === 'string')) {
        const select = first as HTMLSelectElement;
        const selected = new Set(value as string[]);
        Array.from(select.options).forEach(option => { option.selected = selected.has(option.value); });
      } else if (
        (first.tagName.toLowerCase() === 'input' ||
         first.tagName.toLowerCase() === 'textarea' ||
         first.tagName.toLowerCase() === 'select') &&
        (typeof value === 'string' || typeof value === 'number')
      ) {
        setValue(first, String(value));
      } else {
        remaining[key] = value;
        continue;
      }
      dispatchControlEvents(first);
      restoredCount++;
    }

    if (restoredCount > 0) {
      if (Object.keys(remaining).length === 0) this.clearFormState();
      else {
        try {
          const updated = JSON.stringify({ ...record, fields: remaining });
          if (updated.length <= 32 * 1024) this.storage.setItem(this.formStateKey, updated);
          else this.clearFormState();
        } catch { this.clearFormState(); }
      }
    }
    return restoredCount > 0;
  }

  public clearFormState(route?: string): void {
    const path = route || (typeof window !== 'undefined' ? window.location.pathname : '/');
    const key = `${this.config.storagePrefix}${this.config.formStateStorageKey}_${encodeURIComponent(path)}`;
    this.storage.removeItem(key);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. LAST LOCATION TRACKING & RESTORATION (Opt-in)
  // ─────────────────────────────────────────────────────────────────────────────

  private get lastLocationKey (): string {
    return `${this.config.storagePrefix}${this.config.lastLocationStorageKey}`;
  }

  public trackLastLocation(): void {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname;
    const isAuth = this.config.authRoutes.some(route => path === route || path.startsWith(`${route}/`));
    if (isAuth) return;

    const safe = this.sanitizeResumeTarget(`${path}${window.location.search}${window.location.hash}`);
    if (!safe) return;
    const url = new URL(safe, window.location.origin);
    const record: LastLocationRecord = {
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
      timestamp: Date.now(),
      scrollY: Number.isFinite(window.scrollY) ? Math.max(0, Math.floor(window.scrollY)) : 0,
    };
    try { this.storage.setItem(this.lastLocationKey, JSON.stringify(record)); }
    catch { /* optional resume history must not interrupt navigation */ }
  }

  /** Returns a recent, validated, same-origin last location or a safe fallback. */
  public getLastLocation(fallback?: string): string {
    const defaultFallback = this.sanitizeResumeTarget(fallback || this.config.defaultHomeRoute) ??
      this.sanitizeUrl(this.config.defaultHomeRoute);
    if (typeof window === 'undefined') return defaultFallback;

    const raw = this.storage.getItem(this.lastLocationKey);
    if (!raw || raw.length > 16_384) return defaultFallback;
    try {
      const record: unknown = JSON.parse(raw);
      if (!record || typeof record !== 'object') return defaultFallback;
      const value = record as Partial<LastLocationRecord>;
      const now = Date.now();
      if (
        typeof value.pathname !== 'string' ||
        !value.pathname.startsWith('/') ||
        (value.search !== undefined && (typeof value.search !== 'string' || value.search.length > 4096)) ||
        (value.hash !== undefined && (typeof value.hash !== 'string' || value.hash.length > 2048)) ||
        !Number.isFinite(value.timestamp) ||
        (value.timestamp as number) > now + 60_000 ||
        now - (value.timestamp as number) > 24 * 60 * 60 * 1000
      ) return defaultFallback;

      const safe = this.sanitizeResumeTarget(`${value.pathname}${value.search || ''}${value.hash || ''}`);
      if (!safe) return defaultFallback;
      const pathname = new URL(safe, window.location.origin).pathname;
      const isAuth = this.config.authRoutes.some(route => pathname === route || pathname.startsWith(`${route}/`));
      return isAuth ? defaultFallback : safe;
    } catch {
      return defaultFallback;
    }
  }

  public async resumeLastLocation(fallback?: string, options: NavigationOptions = {}): Promise<boolean> {
    const target = this.getLastLocation(fallback);
    return this.navigate(target, options);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. SECURE ROUTING & ROUTE GUARDS (Bulk & Wildcard Support)
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Registers validated same-origin route patterns. Invalid patterns are ignored
   * rather than being stored as rules that can never be interpreted safely.
   */
  public registerRule(rule: SecureRouteRule): void {
    if (!rule || (typeof rule.guard !== 'boolean' && typeof rule.guard !== 'function')) return;
    const patterns = Array.isArray(rule.pattern) ? rule.pattern : [rule.pattern];
    for (const pattern of patterns) {
      if (
        typeof pattern !== 'string' ||
        !pattern.startsWith('/') ||
        pattern.startsWith('//') ||
        pattern.includes(String.fromCharCode(92)) ||
        pattern.length > 512
      ) continue;
      this.secureRules.set(pattern, { ...rule, pattern });
    }
  }

  /** Registers each valid rule independently; one malformed item cannot abort the batch. */
  public registerRules(rules: SecureRouteRule[]): void {
    if (!Array.isArray(rules)) return;
    for (const rule of rules) this.registerRule(rule);
  }

  public unregisterRule (pattern: string): void {
    this.secureRules.delete(pattern);
  }

  public clearRules (): void {
    this.secureRules.clear();
  }

  public async evaluateRouteAccess (
    targetPath: string,
    originPath: string
  ): Promise<{allowed: boolean; redirect?: string;}> {
    for(const [pattern, rule] of this.secureRules.entries()) {
      const {matches} = this.matchRoutePattern(pattern, targetPath);
      if(!matches) continue;

      let allowed = false;
      let redirectTarget = rule.fallback || this.config.defaultLoginRoute;

      if(typeof rule.guard === 'boolean') {
        allowed = rule.guard;
      } else if(typeof rule.guard === 'function') {
        const result = await rule.guard(targetPath, originPath);
        if(typeof result === 'boolean') {
          allowed = result;
        } else if(typeof result === 'string') {
          allowed = false;
          redirectTarget = result;
        }
      }

      if(!allowed) {
        if(rule.onDenied) {
          try {
            rule.onDenied(targetPath, originPath);
          } catch(e) {
            console.error('[Navigo] Error in onDenied handler:', e);
          }
        }
        return {allowed: false, redirect: redirectTarget};
      }
    }

    return {allowed: true};
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. CORE NAVIGATION DISPATCHER WITH UNIVERSAL EXECUTION
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Universal programmatic navigation method.
   * Evaluates guards, checks for open redirects, notifies hooks, and executes navigation.
   *
   * Automatically executes real browser navigation:
   * 1. Uses routerAdapter (Next.js/React Router) if registered.
   * 2. Falls back instantly to window.location.replace/assign (zero provider config needed!).
   */
  public async navigate(target: NavigationTarget, options: NavigationOptions = {}): Promise<boolean> {
    return this.navigateInternal(target, options, 0);
  }

  /**
   * Executes navigation with a bounded redirect depth. Redirects caused by a
   * denied route are evaluated once more; a denied fallback never recursively
   * redirects forever.
   */
  private async navigateInternal(
    target: NavigationTarget,
    options: NavigationOptions,
    redirectDepth: number
  ): Promise<boolean> {
    if (this.disposed || typeof window === 'undefined') return false;

    const destination = resolveNavigoSafeUrl(target, window.location.origin);
    if (!destination) return false;
    const origin = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (options.guard !== undefined) {
      let allowed = false;
      try {
        allowed = typeof options.guard === 'boolean' ? options.guard : await options.guard();
      } catch {
        // Guard failures are denied; callers must not accidentally gain access.
        allowed = false;
      }

      if (!allowed) {
        const fallback = this.sanitizeUrl(options.fallback || this.config.defaultHomeRoute);
        if (redirectDepth === 0 && fallback !== destination && fallback !== origin) {
          await this.navigateInternal(fallback, { replace: true }, redirectDepth + 1);
        }
        return false;
      }
    }

    let access: { allowed: boolean; redirect?: string };
    try {
      access = await this.evaluateRouteAccess(destination, origin);
    } catch {
      access = { allowed: false, redirect: this.config.defaultLoginRoute };
    }

    if (!access.allowed) {
      if (options.saveOrigin !== false) this.saveOrigin(origin);
      const redirect = this.sanitizeUrl(access.redirect || this.config.defaultLoginRoute);
      if (redirectDepth === 0 && redirect !== destination && redirect !== origin) {
        await this.navigateInternal(redirect, { replace: true }, redirectDepth + 1);
      }
      return false;
    }

    for (const hook of this.beforeHooks) {
      try {
        const canProceed = await hook(destination, origin, options);
        if (canProceed === false) return false;
      } catch {
        // An interceptor may enforce unsaved-change or policy checks. Fail closed.
        return false;
      }
    }

    if (options.preserveForm || this.config.preserveFormInputs) {
      this.saveFormState();
    }

    let finalUrl = destination;
    if (options.params && Object.keys(options.params).length > 0) {
      try {
        finalUrl = appendNavigoQueryParams(destination, options.params);
      } catch {
        return false;
      }
    }

    if (options.saveOrigin) this.saveOrigin(origin);
    if (this.config.rememberLastLocation) this.trackLastLocation();

    this.pushToHistoryStack(finalUrl);

    if (options.scroll !== false) {
      try {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: typeof options.scroll === 'string' ? options.scroll : 'auto',
        });
      } catch {
        // Scroll restoration is progressive enhancement and must not block routing.
      }
    }

    try {
      window.dispatchEvent(
        new CustomEvent('navigo_navigate', {
          detail: { to: finalUrl, from: origin, options },
        })
      );
    } catch {
      // Event dispatch is optional for non-standard browser hosts.
    }

    if (this.routerAdapter && !options.hard) {
      try {
        if (options.replace) await this.routerAdapter.replace(finalUrl);
        else await this.routerAdapter.push(finalUrl);

        for (const hook of this.afterHooks) {
          try {
            await hook(finalUrl, origin, options);
          } catch {
            // Post-navigation observers cannot roll back a committed navigation.
          }
        }
        return true;
      } catch {
        // Adapter failure falls back to a full browser navigation below.
      }
    }

    try {
      if (options.replace) window.location.replace(finalUrl);
      else window.location.assign(finalUrl);
      return true;
    } catch {
      return false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. SPECULATION RULES & LEAK-FREE PREFETCHING (Data-Saver Aware)
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Adds a same-origin URL to a bounded speculative-prefetch queue. Data Saver
   * and slow connections are respected; evicted DOM rules are removed too.
   */
  public prefetch(
    url: string,
    eagerness: 'immediate' | 'moderate' | 'conservative' = 'moderate'
  ): void {
    if (this.disposed || typeof window === 'undefined' || typeof document === 'undefined' || !url) return;
    if (this.config.prefetchMaxEntries <= 0) return;

    if (this.config.prefetchDataSaverAware) {
      const connection = (window.navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }).connection;
      if (
        connection?.saveData === true ||
        connection?.effectiveType === '2g' ||
        connection?.effectiveType === 'slow-2g'
      ) return;
    }

    const safeUrl = resolveNavigoSafeUrl(url, window.location.origin);
    if (!safeUrl) return;
    const safeEagerness = eagerness === 'immediate' || eagerness === 'moderate' || eagerness === 'conservative'
      ? eagerness
      : 'moderate';
    let normalized: string;
    try {
      const parsed = new URL(safeUrl, window.location.origin);
      if (parsed.origin !== window.location.origin) return;
      parsed.hash = '';
      normalized = `${parsed.pathname}${parsed.search}`;
    } catch {
      return;
    }

    if (!document.head) return;
    if (this.prefetchedUrls.has(normalized)) {
      const existingIndex = this.prefetchedQueue.indexOf(normalized);
      if (existingIndex >= 0) {
        this.prefetchedQueue.splice(existingIndex, 1);
        this.prefetchedQueue.push(normalized);
      }
      return;
    }
    const sensitiveQuery = /password|secret|token|auth|session|credential|code|api[-_]?key/i;
    for (const key of new URL(normalized, window.location.origin).searchParams.keys()) {
      if (sensitiveQuery.test(key)) return;
    }

    while (this.prefetchedQueue.length >= this.config.prefetchMaxEntries) {
      const oldest = this.prefetchedQueue.shift();
      if (!oldest) break;
      this.prefetchedUrls.delete(oldest);
      this.prefetchedNodes.get(oldest)?.remove();
      this.prefetchedNodes.delete(oldest);
    }

    let node: HTMLElement | null = null;
    try {
      const supportsSpeculation =
        this.config.enableSpeculationRules &&
        typeof HTMLScriptElement !== 'undefined' &&
        typeof HTMLScriptElement.supports === 'function' &&
        HTMLScriptElement.supports('speculationrules');

      if (supportsSpeculation) {
        node = this.injectSpeculationRule(normalized, safeEagerness);
      } else {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = normalized;
        link.as = 'document';
        link.referrerPolicy = 'strict-origin-when-cross-origin';
        document.head.appendChild(link);
        node = link;
      }
    } catch {
      return;
    }

    if (!node) return;
    this.prefetchedUrls.add(normalized);
    this.prefetchedQueue.push(normalized);
    this.prefetchedNodes.set(normalized, node);
  }

  /** Injects a removable Speculation Rules element for one normalized URL. */
  private injectSpeculationRule(url: string, eagerness: string): HTMLScriptElement | null {
    try {
      const script = document.createElement('script');
      script.type = 'speculationrules';
      script.textContent = JSON.stringify({
        prerender: [{ source: 'list', urls: [url], eagerness }],
      });
      document.head.appendChild(script);
      return script;
    } catch {
      return null;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 8. MULTI-PURPOSE BROADCAST ENGINE (Auth, Keyed State, Origin-Scoped)
  // ─────────────────────────────────────────────────────────────────────────────

  private initCrossTabSync(): void {
    if (typeof window === 'undefined' || this.broadcastChannel || this.storageListener) return;
    const channelName = `${this.config.storagePrefix}tab_sync`;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel(channelName);
        this.broadcastChannel.onmessage = (event) => {
          this.handleIncomingBroadcast(event.data);
        };
        return;
      } catch {
        this.broadcastChannel = null;
      }
    }

    this.storageListener = (event: StorageEvent) => {
      if (!event.key?.startsWith(`${channelName}:`) || !event.newValue) return;
      try {
        this.handleIncomingBroadcast(JSON.parse(event.newValue));
      } catch {
        // Ignore malformed cross-tab messages.
      }
    };
    window.addEventListener('storage', this.storageListener);
  }

  private handleIncomingBroadcast(payload: unknown): void {
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('action' in payload) ||
      typeof payload.action !== 'string' ||
      !/^[A-Za-z0-9:_-]{1,128}$/.test(payload.action) ||
      !('senderId' in payload) ||
      typeof payload.senderId !== 'string' ||
      payload.senderId.length === 0 ||
      payload.senderId.length > 128 ||
      payload.senderId === this.tabId ||
      !('timestamp' in payload) ||
      typeof payload.timestamp !== 'number' ||
      !Number.isFinite(payload.timestamp) ||
      Date.now() - payload.timestamp > 5 * 60 * 1000 ||
      payload.timestamp > Date.now() + 60_000
    ) return;

    let serialized: string;
    try {
      serialized = JSON.stringify(payload) ?? '';
      if (serialized.length > 16 * 1024) return;
      if ('data' in payload && !this.isSafeBroadcastData(payload.data)) return;
    } catch {
      return;
    }

    if (
      ('key' in payload && payload.key !== undefined &&
        (typeof payload.key !== 'string' || payload.key.length > 128 || /[\u0000-\u001f\u007f]/.test(payload.key))) ||
      ('fromRoute' in payload && typeof payload.fromRoute !== 'string')
    ) return;

    const payloadRecord = payload as Record<string, unknown>;
    let safeFromRoute: string | undefined;
    let safeData: unknown = payloadRecord.data;
    try {
      if ('fromRoute' in payload) {
        if (typeof payload.fromRoute !== 'string') return;
        const safe = this.sanitizeResumeTarget(payload.fromRoute);
        if (!safe) return;
        safeFromRoute = safe;
      }
      if (payloadRecord.action === 'REDIRECT') {
        const rawData = payloadRecord.data;
        if (!rawData || typeof rawData !== 'object' ||
            !('target' in rawData) || typeof rawData.target !== 'string') return;
        const safeTarget = this.sanitizeResumeTarget(rawData.target);
        if (!safeTarget) return;
        safeData = { target: safeTarget };
      }
    } catch { return; }

    const message = {
      ...(payload as BroadcastPayload),
      ...(safeFromRoute ? { fromRoute: safeFromRoute } : {}),
      ...(safeData !== undefined ? { data: safeData } : {}),
    } as BroadcastPayload;

    // A broadcast is only a navigation hint; never trust it as authorization.
    if (message.action === 'REDIRECT' && message.data && typeof message.data.target === 'string') {
      void this.navigate(message.data.target, { replace: true });
    }

    // Notify registered listeners
    for(const listener of this.broadcastListeners) {
      try {
        listener(message);
      } catch(e) {
        console.error('[Navigo] Error in broadcast listener:', e);
      }
    }

    // Dispatch DOM event for same-window components
    if (typeof window !== 'undefined') {
      const EventConstructor = (window as Window & typeof globalThis).CustomEvent ?? globalThis.CustomEvent;
      if (EventConstructor) {
        window.dispatchEvent(new EventConstructor('navigo_broadcast', { detail: message }));
      }
    }
  }

  /**
   * Broadcasts a message, auth change, or keyed state update to all open tabs for this origin.
   *
   * @param actionOrPayload - Action string or full BroadcastPayload
   * @param data - Optional payload data
   * @param options - Additional options (key, fromRoute)
   */
  private isSafeBroadcastData(value: unknown, depth = 0): boolean {
    if (value === undefined) return true;
    if (depth > 6) return false;
    if (value === null || typeof value === 'boolean') return true;
    if (typeof value === 'string') {
      return value.length <= 4096 &&
        !/(?:access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|client[_-]?secret|password|passphrase|authorization|bearer)\s*[:=]/i.test(value) &&
        !/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i.test(value);
    }
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) {
      return value.length <= 100 && value.every(item => this.isSafeBroadcastData(item, depth + 1));
    }
    if (!value || typeof value !== 'object') return false;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const entries = Object.entries(value);
    if (entries.length > 100) return false;
    const sensitiveKey = /password|passphrase|secret|token|authorization|cookie|credential|session|api[-_]?key|private[-_]?key|signing[-_]?key|^auth(?:entication)?$|^pin$|^otp$/i;
    return entries.every(([key, item]) =>
      key.length > 0 &&
      key.length <= 128 &&
      !sensitiveKey.test(key) &&
      !/[\u0000-\u001f\u007f]/.test(key) &&
      this.isSafeBroadcastData(item, depth + 1)
    );
  }

  /**
   * Broadcasts a bounded, JSON-safe, non-sensitive message to same-origin tabs.
   * Messages are notifications only and must never contain credentials or
   * be used as proof that a user is authenticated.
   */
  public broadcast<T = unknown>(
    actionOrPayload: string | Partial<BroadcastPayload<T>>,
    data?: T,
    options: { key?: string; fromRoute?: string } = {}
  ): void {
    if (this.disposed) return;
    const currentRoute =
      options.fromRoute || (typeof window !== 'undefined' ? window.location.pathname : '/');
    const fromRoute = typeof window !== 'undefined'
      ? this.sanitizeResumeTarget(currentRoute)
      : null;
    if (!fromRoute) return;

    let payload: BroadcastPayload<T>;
    if (typeof actionOrPayload === 'string') {
      const isRedirect = actionOrPayload.startsWith('/') ||
        /^https?:\/\//i.test(actionOrPayload);
      if (isRedirect) {
        const target = typeof window !== 'undefined'
          ? this.sanitizeResumeTarget(actionOrPayload)
          : null;
        if (!target) return;
        payload = {
          action: 'REDIRECT',
          data: { target } as T,
          fromRoute,
          senderId: this.tabId,
          timestamp: Date.now(),
        };
      } else {
        if (!/^[A-Za-z0-9:_-]{1,128}$/.test(actionOrPayload)) return;
        payload = {
          action: actionOrPayload,
          key: options.key,
          data,
          fromRoute,
          senderId: this.tabId,
          timestamp: Date.now(),
        };
      }
    } else {
      const action = actionOrPayload.action || 'CUSTOM';
      if (typeof action !== 'string' || !/^[A-Za-z0-9:_-]{1,128}$/.test(action)) return;
      const key = actionOrPayload.key ?? options.key;
      if (key !== undefined && (typeof key !== 'string' || key.length > 128 ||
          /[\u0000-\u001f\u007f]/.test(key))) return;
      const requestedRoute = actionOrPayload.fromRoute ?? fromRoute;
      const safeRoute = typeof window !== 'undefined'
        ? this.sanitizeResumeTarget(requestedRoute)
        : null;
      if (!safeRoute) return;
      payload = {
        action,
        key,
        data: actionOrPayload.data !== undefined ? actionOrPayload.data : data,
        fromRoute: safeRoute,
        senderId: this.tabId,
        timestamp: Date.now(),
      };
    }

    if (!this.isSafeBroadcastData(payload.data)) return;
    let serialized: string;
    try {
      serialized = JSON.stringify(payload);
      if (serialized.length > 16 * 1024) return;
      payload = JSON.parse(serialized) as BroadcastPayload<T>;
    } catch {
      return;
    }

    let delivered = false;
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(payload);
        delivered = true;
      } catch {
        // Fall through to the storage-event transport if BroadcastChannel is unavailable.
      }
    }
    if (!delivered && typeof window !== 'undefined') {
      try {
        const channelKey = `${this.config.storagePrefix}tab_sync:${this.tabId}:${payload.timestamp}:${++this.broadcastSequence}`;
        window.localStorage.setItem(channelKey, serialized);
        this.broadcastStorageKeys.add(channelKey);
        const timer = setTimeout(() => {
          this.broadcastCleanupTimers.delete(timer);
          this.broadcastStorageKeys.delete(channelKey);
          try { window.localStorage.removeItem(channelKey); } catch { /* optional cross-tab fallback */ }
        }, 500);
        this.broadcastCleanupTimers.add(timer);
      } catch {
        // Cross-tab synchronization is progressive enhancement.
      }
    }

    for (const listener of this.broadcastListeners) {
      try { listener(payload); } catch { /* isolate listeners */ }
    }
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('navigo_broadcast', { detail: payload }));
      } catch { /* DOM event bridge is optional */ }
    }
  }

  /**
   * Broadcasts only an authentication state hint. Receiving tabs must refresh
   * their own server-backed session; no user profile, token or session data is sent.
   */
  public broadcastAuth(state: 'logged_in' | 'logged_out'): void {
    if (state !== 'logged_in' && state !== 'logged_out') return;
    this.broadcast('AUTH_CHANGE', undefined, { key: state });
  }

  /**
   * Listens for cross-tab or local broadcasts matching optional filter criteria.
   *
   * @param filter - Action string or filter criteria
   * @param callback - Message handler function
   * @returns Unsubscribe function
   */
  public onBroadcast<T = any> (
    filter: string | BroadcastFilter,
    callback: (message: BroadcastPayload<T>) => void
  ): () => void {
    const handler = (payload: BroadcastPayload) => {
      if(typeof filter === 'string') {
        if(filter === '*' || payload.action === filter || payload.key === filter) {
          callback(payload as BroadcastPayload<T>);
        }
        return;
      }

      if(filter.action) {
        const actions = Array.isArray(filter.action) ? filter.action : [filter.action];
        if(!actions.includes(payload.action)) return;
      }

      if(filter.key) {
        const keys = Array.isArray(filter.key) ? filter.key : [filter.key];
        if(!payload.key || !keys.includes(payload.key)) return;
      }

      if(filter.fromRoute && payload.fromRoute !== filter.fromRoute) {
        return;
      }

      callback(payload as BroadcastPayload<T>);
    };

    this.broadcastListeners.add(handler);
    return () => this.broadcastListeners.delete(handler);
  }

  /**
   * Cleans outdated cache entries and stale temporary storage items.
   */
  /**
   * Removes expired Navigo records from the same-tab store. This intentionally
   * never scans localStorage because Navigo no longer writes there.
   */
  public cleanupStaleData(): void {
    if (typeof window === 'undefined') return;
    try {
      const storage = window.sessionStorage;
      const now = Date.now();
      const maxAge = 24 * 60 * 60 * 1000;
      for (let index = storage.length - 1; index >= 0; index--) {
        const key = storage.key(index);
        if (!key || !key.startsWith(this.config.storagePrefix)) continue;
        const raw = storage.getItem(key);
        if (!raw) continue;
        try {
          const item: unknown = JSON.parse(raw);
          if (
            item &&
            typeof item === 'object' &&
            'timestamp' in item &&
            typeof item.timestamp === 'number' &&
            (!Number.isFinite(item.timestamp) ||
              item.timestamp > now + 60_000 ||
              now - item.timestamp > maxAge)
          ) {
            storage.removeItem(key);
          }
        } catch {
          // Non-JSON entries such as the bounded history stack are left intact.
        }
      }
    } catch {
      // Storage may be blocked; memory fallback is tab-lifetime and self-cleaning.
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 9. INTERNAL SESSION HISTORY STACK & INTELLIGENT BACK
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Restores a bounded same-tab navigation history and tracks browser back/forward
   * without appending duplicate entries when the user moves through existing history.
   */
  private initHistoryTracker(): void {
    const stackKey = `${this.config.storagePrefix}history_stack`;
    const stored = this.storage.getItem(stackKey);
    if (stored) {
      try {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          this.historyStack = parsed
            .filter((item): item is string => typeof item === 'string')
            .map((item) => this.sanitizeUrl(item))
            .slice(-this.config.maxStackDepth);
        }
      } catch {
        this.historyStack = [];
      }
    }

    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (this.historyStack.length === 0 || this.historyStack[this.historyStack.length - 1] !== current) {
      this.pushToHistoryStack(current);
    }

    this.popStateListener = () => {
      const now = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const previousIndex = this.historyStack.lastIndexOf(now);
      if (previousIndex >= 0) {
        this.historyStack = this.historyStack.slice(0, previousIndex + 1);
        this.storage.setItem(stackKey, JSON.stringify(this.historyStack));
      } else {
        this.pushToHistoryStack(now);
      }
    };
    window.addEventListener('popstate', this.popStateListener);
  }

  private pushToHistoryStack(url: string): void {
    const safeUrl = this.sanitizeUrl(url);
    if (this.historyStack[this.historyStack.length - 1] === safeUrl) return;
    this.historyStack.push(safeUrl);
    if(this.historyStack.length > this.config.maxStackDepth) {
      this.historyStack.shift();
    }
    this.storage.setItem(`${this.config.storagePrefix}history_stack`, JSON.stringify(this.historyStack));
  }

  public canGoBack (): boolean {
    return this.historyStack.length > 1;
  }

  public async back (fallback?: string): Promise<void> {
    const defaultFallback = fallback || this.config.defaultHomeRoute;
    if(typeof window === 'undefined') return;

    if(this.canGoBack()) {
      this.historyStack.pop();
      const previous = this.historyStack.pop();
      if(previous) {
        await this.navigate(previous, {replace: true});
        return;
      }
    }

    await this.navigate(defaultFallback, {replace: true});
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 10. ROUTE PATTERN MATCHING & PARAMETER EXTRACTION
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Matches exact paths, named single-segment parameters and terminal wildcards.
   * Malformed percent-encoding or invalid patterns fail closed instead of
   * throwing through a navigation event.
   */
  public matchRoutePattern(
    pattern: string,
    pathname: string
  ): { matches: boolean; params: RouteParams } {
    // Legacy Navigo treated a terminal /* as a catch-all. Preserve that
    // contract while the package's standalone API gives * single-segment meaning.
    const compatiblePattern = pattern.endsWith('/*')
      ? `${pattern.slice(0, -2)}/**`
      : pattern;
    return matchNavigoRoutePattern(compatiblePattern, pathname);
  }
  // ─────────────────────────────────────────────────────────────────────────────
  // 11. QUERY STRING BUILDER & BREADCRUMBS
  // ─────────────────────────────────────────────────────────────────────────────

  public buildQueryString (params: QueryParams): string {
    return buildNavigoQueryString(params);
  }
  public generateBreadcrumbs (
    pathname: string,
    customLabels: Record<string, string> = {}
  ): NavigoBreadcrumb[] {
    const clean = pathname.split('?')[0].split('#')[0];
    const segments = clean.split('/').filter(Boolean);

    const crumbs: NavigoBreadcrumb[] = [
      {
        label: customLabels['/'] || customLabels['home'] || 'Home',
        href: '/',
        isCurrent: segments.length === 0,
      },
    ];

    let accumulated = '';

    for(let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      accumulated += `/${segment}`;
      const isCurrent = i === segments.length - 1;

      let label = customLabels[accumulated] || customLabels[segment];

      if(!label) {
        label = segment
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (char) => char.toUpperCase());
      }

      crumbs.push({
        label,
        href: accumulated,
        isCurrent,
      });
    }

    return crumbs;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 12. INTERCEPTORS & HOOKS
  // ─────────────────────────────────────────────────────────────────────────────

  public beforeEach (hook: NavigationHook): () => void {
    this.beforeHooks.add(hook);
    return () => this.beforeHooks.delete(hook);
  }

  public afterEach (hook: NavigationHook): () => void {
    this.afterHooks.add(hook);
    return () => this.afterHooks.delete(hook);
  }

  /** Returns defensive copies of registered policies for isolated engine adapters. */
  public getRegisteredRules(): SecureRouteRule[] {
    return Array.from(this.secureRules.values(), rule => ({
      ...rule,
      pattern: Array.isArray(rule.pattern) ? [...rule.pattern] : rule.pattern,
    }));
  }

  /** Returns a snapshot of before-navigation hooks for engine attachment. */
  public getBeforeHooks(): NavigationHook[] {
    return [...this.beforeHooks];
  }

  /** Returns a snapshot of after-navigation hooks for engine attachment. */
  public getAfterHooks(): NavigationHook[] {
    return [...this.afterHooks];
  }

  /**
   * Pushes a new origin onto the origin stack in safe storage.
   * Stores a JSON‑encoded array; the newest entry is at the end.
   */
  private pushOrigin(origin: string): void {
    const safe = this.sanitizeResumeTarget(origin);
    if (!safe) return;
    const pathname = new URL(safe, typeof window !== 'undefined' ? window.location.origin : this.config.siteDomain).pathname;
    const isAuth = this.config.authRoutes.some(route => pathname === route || pathname.startsWith(`${route}/`));
    if (isAuth) return;

    const existing = this.storage.getItem(this.originKey);
    let stack: string[] = [];
    if (existing) {
      try {
        const parsed: unknown = JSON.parse(existing);
        if (Array.isArray(parsed)) {
          stack = parsed
            .filter((item): item is string => typeof item === 'string')
            .map(item => this.sanitizeResumeTarget(item))
            .filter((item): item is string => item !== null);
        }
      } catch {
        this.storage.removeItem(this.originKey);
      }
    }
    if (stack.at(-1) === safe) return;
    stack.push(safe);
    if (stack.length > this.config.maxStackDepth) stack = stack.slice(-this.config.maxStackDepth);
    this.storage.setItem(this.originKey, JSON.stringify(stack));
  }

  /** Returns the newest valid origin without mutating the stack. */
  private peekOrigin(): string | null {
    const stored = this.storage.getItem(this.originKey);
    if (!stored) return null;
    try {
      const parsed: unknown = JSON.parse(stored);
      if (!Array.isArray(parsed)) return null;
      for (let index = parsed.length - 1; index >= 0; index--) {
        const item = parsed[index];
        if (typeof item !== 'string') continue;
        const safe = this.sanitizeResumeTarget(item);
        if (safe) return safe;
      }
      return null;
    } catch {
      return null;
    }
  }

  /** Removes the newest stack entry and clears malformed storage. */
  private popOrigin(): void {
    const stored = this.storage.getItem(this.originKey);
    if (!stored) return;
    try {
      const parsed: unknown = JSON.parse(stored);
      if (!Array.isArray(parsed)) {
        this.storage.removeItem(this.originKey);
        return;
      }
      const stack = parsed
        .filter((item): item is string => typeof item === 'string')
        .map(item => this.sanitizeResumeTarget(item))
        .filter((item): item is string => item !== null);
      stack.pop();
      if (stack.length === 0) this.storage.removeItem(this.originKey);
      else this.storage.setItem(this.originKey, JSON.stringify(stack.slice(-this.config.maxStackDepth)));
    } catch {
      this.storage.removeItem(this.originKey);
    }
  }
}