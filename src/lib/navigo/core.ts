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
 * - Safe Multi-Tier Storage (sessionStorage -> localStorage -> cookie -> window.name -> Memory Map)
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
type StorageTier = 'session' | 'local' | 'cookie' | 'windowName' | 'memory';

/**
 * Sensitive input field name/id regexes strictly barred from preservation for user security.
 */
const SENSITIVE_INPUT_REGEXES: RegExp[] = [
  /pass(word)?/i,
  /secret/i,
  /token/i,
  /credit[-_]?card/i,
  /cc[-_]?number/i,
  /cvv/i,
  /cvc/i,
  /ssn/i,
  /pin/i,
  /auth[-_]?code/i,
];

/**
 * Leak-free, tiered fallback storage engine.
 */
class SafeStorage {
  private activeTier: StorageTier | null = null;
  private memory = new Map<string, string>();

  private detectTier(): StorageTier {
    if (typeof window === 'undefined') return 'memory';
    if (this.activeTier) return this.activeTier;

    // Tier 1: sessionStorage (tab-bound, survives page reloads)
    try {
      const testKey = '__nav_test_s__';
      window.sessionStorage.setItem(testKey, '1');
      window.sessionStorage.removeItem(testKey);
      this.activeTier = 'session';
      return 'session';
    } catch {}

    // Tier 2: localStorage (persists across reloads & tabs)
    try {
      const testKey = '__nav_test_l__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      this.activeTier = 'local';
      return 'local';
    } catch {}

    // Tier 3: document.cookie (survives hard navigations even when web storage is disabled)
    try {
      if (typeof document !== 'undefined' && typeof document.cookie === 'string') {
        const testKey = '__nav_test_c__';
        document.cookie = `${testKey}=1; SameSite=Lax; path=/`;
        if (document.cookie.indexOf(testKey) !== -1) {
          document.cookie = `${testKey}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
          this.activeTier = 'cookie';
          return 'cookie';
        }
      }
    } catch {}

    // Tier 4: window.name (DOM property surviving navigation in the same tab)
    try {
      if (typeof window.name === 'string') {
        this.activeTier = 'windowName';
        return 'windowName';
      }
    } catch {}

    // Tier 5: in-memory Map fallback
    this.activeTier = 'memory';
    return 'memory';
  }

  private getCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(new RegExp('(?:^|; )' + encodeURIComponent(name) + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  }

  private setCookie(name: string, value: string): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=86400; SameSite=Lax; path=/`;
  }

  private removeCookie(name: string): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }

  private getWindowNameStore(): Record<string, string> {
    try {
      if (window.name && window.name.startsWith('{') && window.name.endsWith('}')) {
        return JSON.parse(window.name);
      }
    } catch {}
    return {};
  }

  private setWindowNameStore(store: Record<string, string>): void {
    try {
      window.name = JSON.stringify(store);
    } catch {}
  }

  public getItem(key: string): string | null {
    const tier = this.detectTier();
    switch (tier) {
      case 'session':
        try {
          return window.sessionStorage.getItem(key);
        } catch {
          this.activeTier = null;
          return this.getItem(key);
        }
      case 'local':
        try {
          return window.localStorage.getItem(key);
        } catch {
          this.activeTier = null;
          return this.getItem(key);
        }
      case 'cookie':
        return this.getCookie(key);
      case 'windowName':
        return this.getWindowNameStore()[key] ?? null;
      case 'memory':
      default:
        return this.memory.get(key) ?? null;
    }
  }

  public setItem(key: string, value: string): void {
    const tier = this.detectTier();
    switch (tier) {
      case 'session':
        try {
          window.sessionStorage.setItem(key, value);
          return;
        } catch {
          this.activeTier = null;
          this.setItem(key, value);
          return;
        }
      case 'local':
        try {
          window.localStorage.setItem(key, value);
          return;
        } catch {
          this.activeTier = null;
          this.setItem(key, value);
          return;
        }
      case 'cookie':
        this.setCookie(key, value);
        return;
      case 'windowName': {
        const store = this.getWindowNameStore();
        store[key] = value;
        this.setWindowNameStore(store);
        return;
      }
      case 'memory':
      default:
        this.memory.set(key, value);
        return;
    }
  }

  public removeItem(key: string): void {
    const tier = this.detectTier();
    switch (tier) {
      case 'session':
        try {
          window.sessionStorage.removeItem(key);
          return;
        } catch {}
        break;
      case 'local':
        try {
          window.localStorage.removeItem(key);
          return;
        } catch {}
        break;
      case 'cookie':
        this.removeCookie(key);
        return;
      case 'windowName': {
        const store = this.getWindowNameStore();
        delete store[key];
        this.setWindowNameStore(store);
        return;
      }
      case 'memory':
      default:
        this.memory.delete(key);
        return;
    }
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
  private broadcastChannel: BroadcastChannel | null = null;
  private tabId: string;
  private routerAdapter: NavigoRouterAdapter | null = null;

  private constructor(customConfig: NavigoConfig = {}) {
    this.tabId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2, 10);

    this.storage = new SafeStorage();

    this.config = {
      defaultLoginRoute: customConfig.defaultLoginRoute || '/login',
      defaultRegisterRoute: customConfig.defaultRegisterRoute || '/register',
      defaultHomeRoute: customConfig.defaultHomeRoute || '/',
      authRoutes: customConfig.authRoutes || ['/login', '/register', '/reset-password'],
      storagePrefix: customConfig.storagePrefix || 'navigo_',
      maxStackDepth: customConfig.maxStackDepth || 50,
      enableCrossTabSync: customConfig.enableCrossTabSync !== false,
      enableSpeculationRules: customConfig.enableSpeculationRules !== false,
      prefetchDataSaverAware: customConfig.prefetchDataSaverAware !== false,
      prefetchMaxEntries: customConfig.prefetchMaxEntries || 50,
      rememberLastLocation: customConfig.rememberLastLocation === true,
      lastLocationStorageKey: customConfig.lastLocationStorageKey || 'navigo_last_loc',
      preserveFormInputs: customConfig.preserveFormInputs === true,
      formStateStorageKey: customConfig.formStateStorageKey || 'navigo_form_state',
      sensitiveInputPatterns: customConfig.sensitiveInputPatterns || SENSITIVE_INPUT_REGEXES,
      siteDomain:
        customConfig.siteDomain ||
        (typeof window !== 'undefined' ? window.location.origin : 'https://example.com'),
    };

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

  public static getInstance (customConfig?: NavigoConfig): NavigoCore {
    if(!NavigoCore.instance) {
      NavigoCore.instance = new NavigoCore(customConfig);
    } else if(customConfig) {
      NavigoCore.instance.configure(customConfig);
    }
    return NavigoCore.instance;
  }

  public configure (customConfig: Partial<NavigoConfig>): void {
    this.config = {
      ...this.config,
      ...customConfig,
    };
  }

  public getConfig (): Readonly<Required<NavigoConfig>> {
    return this.config;
  }

  /**
   * Registers a client router adapter (Next.js useRouter, React Router, etc.).
   */
  public setAdapter (adapter: NavigoRouterAdapter | null): void {
    this.routerAdapter = adapter;
  }

  public getAdapter (): NavigoRouterAdapter | null {
    return this.routerAdapter;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. URL SANITIZATION (Open-Redirect & Security Defense)
  // ─────────────────────────────────────────────────────────────────────────────

  public sanitizeUrl (url: NavigationTarget): string {
    const raw = typeof url === 'string' ? url : url.toString();
    const trimmed = raw.trim();

    if(!trimmed) return this.config.defaultHomeRoute;

    // Strict dangerous protocol rejection
    if(/^(javascript|vbscript|data|file):/i.test(trimmed)) {
      console.warn(`[Navigo] Blocked dangerous protocol navigation: ${trimmed}`);
      return this.config.defaultHomeRoute;
    }

    // Protocol-relative URL bypass protection (//evil.com)
    if(trimmed.startsWith('//')) {
      console.warn(`[Navigo] Blocked protocol-relative navigation attempt: ${trimmed}`);
      return this.config.defaultHomeRoute;
    }

    // Absolute URLs
    if(/^https?:\/\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        if(typeof window !== 'undefined' && parsed.origin !== window.location.origin) {
          console.warn(`[Navigo] Open-redirect prevented to untrusted external origin: ${parsed.origin}`);
          return this.config.defaultHomeRoute;
        }
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
      } catch {
        return this.config.defaultHomeRoute;
      }
    }

    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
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
  public saveOrigin (customOrigin?: string): void {
    if(typeof window === 'undefined') return;

    const target = customOrigin || `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const sanitized = this.sanitizeUrl(target);

    // Never save auth screens as return targets
    const isAuthRoute = this.config.authRoutes.some((route) => {
      return sanitized === route || sanitized.startsWith(`${route}?`) || sanitized.startsWith(`${route}/`);
    });

    if(isAuthRoute) return;

    // Store in origin stack
    this.pushOrigin(sanitized);
  }

  /**
   * Retrieves the saved resume target using multi-stage discovery:
   * SafeStorage -> URL Query (?returnTo, ?from) -> same-origin document.referrer -> fallback.
   *
   * @param fallback - URL to return if no origin was discovered
   */
  public getOrigin (fallback?: string): string {
    const defaultFallback = fallback || this.config.defaultHomeRoute;

    // Stage 1: Explicitly saved origin in stack (peek the last entry)
    const stored = this.storage.getItem(this.originKey);
    if(stored) {
      try {
        const stack: string[] = JSON.parse(stored);
        if(stack.length > 0) {
          const sanitized = this.sanitizeUrl(stack[stack.length - 1]);
          const isAuth = this.config.authRoutes.some((route) => sanitized === route || sanitized.startsWith(`${route}?`));
          if(!isAuth && sanitized !== '/') return sanitized;
        }
      } catch { }
    }

    // Stage 2: URL Query parameters (?returnTo, ?from, ?redirect)
    const params = new URLSearchParams(window.location.search);
    const queryTarget = params.get('returnTo') || params.get('from') || params.get('redirect');
    if(queryTarget) {
      const sanitized = this.sanitizeUrl(queryTarget);
      const isAuth = this.config.authRoutes.some((route) => sanitized === route || sanitized.startsWith(`${route}?`));
      if(!isAuth) return sanitized;
    }

    // Stage 3: Same-origin document.referrer
    if(document.referrer) {
      try {
        const ref = new URL(document.referrer);
        if(ref.origin === window.location.origin) {
          const isRefAuth = this.config.authRoutes.some((route) => ref.pathname === route || ref.pathname.startsWith(`${route}/`));
          if(!isRefAuth) {
            return this.sanitizeUrl(`${ref.pathname}${ref.search}${ref.hash}`);
          }
        }
      } catch { }
    }

    // Stage 4: Designated fallback
    return defaultFallback;
  }

  /**
   * Clears the stored resume origin from safe storage.
   */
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
    // Remove used origin from stack to avoid loops
    this.popOrigin();

    // Optionally restore preserved form inputs if requested
    if(options.restoreForm || this.config.preserveFormInputs) {
      this.restoreFormState();
    }

    await this.navigate(target, {...options, replace: true});
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. FORM INPUT PROGRESS PRESERVATION & RECOVERY (Opt-in)
  // ─────────────────────────────────────────────────────────────────────────────

  private get formStateKey (): string {
    const path = typeof window !== 'undefined' ? window.location.pathname : '/';
    return `${this.config.storagePrefix}${this.config.formStateStorageKey}_${encodeURIComponent(path)}`;
  }

  private isSensitiveInput (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): boolean {
    const type = (el as HTMLInputElement).type?.toLowerCase() || '';
    if(type === 'password' || type === 'file') return true;

    const autocomplete = el.getAttribute('autocomplete')?.toLowerCase() || '';
    if(
      autocomplete === 'new-password' ||
      autocomplete === 'current-password' ||
      autocomplete === 'cc-number' ||
      autocomplete === 'cc-csc'
    ) {
      return true;
    }

    if(el.hasAttribute('data-navigo-ignore')) return true;

    const identifier = `${el.id} ${el.name} ${el.getAttribute('data-navigo-id') || ''}`;
    for(const pattern of this.config.sensitiveInputPatterns) {
      if(pattern.test(identifier)) return true;
    }

    return false;
  }

  public saveFormState (target?: string | HTMLElement): boolean {
    if(typeof window === 'undefined' || typeof document === 'undefined') return false;

    let root: HTMLElement | null = null;
    if(typeof target === 'string') {
      root = document.querySelector(target);
    } else if(target instanceof HTMLElement) {
      root = target;
    } else {
      root = document.body;
    }

    if(!root) return false;

    const elements = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input, textarea, select'
    );

    const fields: FormStateRecord = {};
    let count = 0;

    elements.forEach((el) => {
      if(this.isSensitiveInput(el)) return;

      const key = el.getAttribute('data-navigo-id') || el.id || el.name;
      if(!key) return;

      if(el instanceof HTMLInputElement) {
        if(el.type === 'checkbox') {
          fields[key] = el.checked;
          count++;
        } else if(el.type === 'radio') {
          if(el.checked) {
            fields[key] = el.value;
            count++;
          }
        } else {
          fields[key] = el.value;
          count++;
        }
      } else if(el instanceof HTMLSelectElement) {
        if(el.multiple) {
          const selected = Array.from(el.selectedOptions).map((o) => o.value);
          fields[key] = selected;
          count++;
        } else {
          fields[key] = el.value;
          count++;
        }
      } else if(el instanceof HTMLTextAreaElement) {
        fields[key] = el.value;
        count++;
      }
    });

    if(count === 0) return false;

    const record: PreservedFormState = {
      route: window.location.pathname,
      timestamp: Date.now(),
      fields,
    };

    this.storage.setItem(this.formStateKey, JSON.stringify(record));
    return true;
  }

  public restoreFormState (target?: string | HTMLElement): boolean {
    if(typeof window === 'undefined' || typeof document === 'undefined') return false;

    const raw = this.storage.getItem(this.formStateKey);
    if(!raw) return false;

    let record: PreservedFormState;
    try {
      record = JSON.parse(raw);
    } catch {
      this.clearFormState();
      return false;
    }

    if(!record || !record.fields || Object.keys(record.fields).length === 0) {
      this.clearFormState();
      return false;
    }

    let root: HTMLElement | null = null;
    if(typeof target === 'string') {
      root = document.querySelector(target);
    } else if(target instanceof HTMLElement) {
      root = target;
    } else {
      root = document.body;
    }

    if(!root) return false;

    let restoredCount = 0;

    for(const [key, val] of Object.entries(record.fields)) {
      const el =
        root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
          `#${CSS.escape(key)}, [data-navigo-id="${CSS.escape(key)}"], [name="${CSS.escape(key)}"]`
        );

      if(!el || this.isSensitiveInput(el)) continue;

      if(el instanceof HTMLInputElement) {
        if(el.type === 'checkbox') {
          el.checked = Boolean(val);
        } else if(el.type === 'radio') {
          if(el.value === String(val)) {
            el.checked = true;
          }
        } else {
          el.value = String(val);
        }
      } else if(el instanceof HTMLSelectElement) {
        if(el.multiple && Array.isArray(val)) {
          Array.from(el.options).forEach((opt) => {
            opt.selected = val.includes(opt.value);
          });
        } else {
          el.value = String(val);
        }
      } else if(el instanceof HTMLTextAreaElement) {
        el.value = String(val);
      }

      el.dispatchEvent(new Event('input', {bubbles: true}));
      el.dispatchEvent(new Event('change', {bubbles: true}));
      restoredCount++;
    }

    // Confirmation cleanup: Once restored, clear storage immediately to avoid memory clog
    this.clearFormState();
    return restoredCount > 0;
  }

  public clearFormState (route?: string): void {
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

  public trackLastLocation (): void {
    if(typeof window === 'undefined') return;

    const path = window.location.pathname;
    const isAuth = this.config.authRoutes.some((route) => path === route || path.startsWith(`${route}/`));
    if(isAuth) return;

    const record: LastLocationRecord = {
      pathname: path,
      search: window.location.search,
      hash: window.location.hash,
      timestamp: Date.now(),
      scrollY: window.scrollY,
    };

    this.storage.setItem(this.lastLocationKey, JSON.stringify(record));
  }

  public getLastLocation (fallback?: string): string {
    const defaultFallback = fallback || this.config.defaultHomeRoute;
    if(typeof window === 'undefined') return defaultFallback;

    const raw = this.storage.getItem(this.lastLocationKey);
    if(!raw) return defaultFallback;

    try {
      const record: LastLocationRecord = JSON.parse(raw);
      if(!record || !record.pathname) return defaultFallback;
      return `${record.pathname}${record.search || ''}${record.hash || ''}`;
    } catch {
      return defaultFallback;
    }
  }

  public async resumeLastLocation (fallback?: string, options: NavigationOptions = {}): Promise<boolean> {
    const target = this.getLastLocation(fallback);
    return this.navigate(target, options);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. SECURE ROUTING & ROUTE GUARDS (Bulk & Wildcard Support)
  // ─────────────────────────────────────────────────────────────────────────────

  public registerRule (rule: SecureRouteRule): void {
    const patterns = Array.isArray(rule.pattern) ? rule.pattern : [rule.pattern];
    for(const pat of patterns) {
      this.secureRules.set(pat, {
        ...rule,
        pattern: pat,
      });
    }
  }

  public registerRules (rules: SecureRouteRule[]): void {
    for(const rule of rules) {
      this.registerRule(rule);
    }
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
  public async navigate (target: NavigationTarget, options: NavigationOptions = {}): Promise<boolean> {
    const rawTarget = typeof target === 'string' ? target : target.toString();
    const destination = this.sanitizeUrl(rawTarget);
    const origin = typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : '/';

    // 1. Ad-hoc guard evaluation
    if(options.guard !== undefined) {
      let adHocAllowed = false;
      if(typeof options.guard === 'boolean') {
        adHocAllowed = options.guard;
      } else if(typeof options.guard === 'function') {
        adHocAllowed = await options.guard();
      }

      if(!adHocAllowed) {
        const fallback = options.fallback || this.config.defaultHomeRoute;
        if(fallback !== origin) {
          await this.navigate(fallback, {replace: true});
        }
        return false;
      }
    }

    // 2. Global route rules evaluation
    const access = await this.evaluateRouteAccess(destination, origin);
    if(!access.allowed) {
      if(options.saveOrigin !== false) {
        this.saveOrigin(origin);
      }
      const redirect = access.redirect || this.config.defaultLoginRoute;
      await this.navigate(redirect, {replace: true});
      return false;
    }

    // 3. Optional form input preservation before departing
    if(options.preserveForm || this.config.preserveFormInputs) {
      this.saveFormState();
    }

    // 4. Execute pre-navigation interceptors (`beforeEach`)
    for(const hook of this.beforeHooks) {
      try {
        const canProceed = await hook(destination, origin, options);
        if(canProceed === false) {
          return false;
        }
      } catch(err) {
        console.error('[Navigo] Error in beforeEach hook:', err);
      }
    }

    // 5. Append query params if specified
    let finalUrl = destination;
    if(options.params && Object.keys(options.params).length > 0) {
      const qs = this.buildQueryString(options.params);
      finalUrl += destination.includes('?') ? `&${qs.replace(/^\?/, '')}` : qs;
    }

    // 6. Record return origin if requested
    if(options.saveOrigin) {
      this.saveOrigin(origin);
    }

    // 7. Track last location if enabled
    if(this.config.rememberLastLocation) {
      this.trackLastLocation();
    }

    // 8. Execute actual client navigation
    if(typeof window !== 'undefined') {
      // Record to internal session history stack
      this.pushToHistoryStack(finalUrl);

      // Scroll behavior
      if(options.scroll !== false) {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: typeof options.scroll === 'string' ? options.scroll : 'auto',
        });
      }

      // Dispatch custom DOM event
      window.dispatchEvent(
        new CustomEvent('navigo_navigate', {
          detail: {to: finalUrl, from: origin, options},
        })
      );

      // REAL BROWSER EXECUTION
      if(this.routerAdapter && !options.hard) {
        try {
          if(options.replace) {
            await this.routerAdapter.replace(finalUrl);
          } else {
            await this.routerAdapter.push(finalUrl);
          }
          return true;
        } catch {
          // Fall back to window.location if router adapter fails
        }
      }

      // Default browser navigation fallback (zero config required!)
      if(options.replace) {
        window.location.replace(finalUrl);
      } else {
        window.location.assign(finalUrl);
      }
      return true;
    }

    // 9. Execute post-navigation interceptors (`afterEach`)
    for(const hook of this.afterHooks) {
      try {
        await hook(finalUrl, origin, options);
      } catch(err) {
        console.error('[Navigo] Error in afterEach hook:', err);
      }
    }

    return true;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. SPECULATION RULES & LEAK-FREE PREFETCHING (Data-Saver Aware)
  // ─────────────────────────────────────────────────────────────────────────────

  public prefetch (url: string, eagerness: 'immediate' | 'moderate' | 'conservative' = 'moderate'): void {
    if(typeof window === 'undefined' || !url) return;

    if(this.config.prefetchDataSaverAware) {
      const conn = (navigator as any).connection;
      if(conn) {
        if(conn.saveData === true) return;
        if(conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g') return;
      }
    }

    if(this.prefetchedUrls.has(url)) return;

    if(this.prefetchedQueue.length >= this.config.prefetchMaxEntries) {
      const oldest = this.prefetchedQueue.shift();
      if(oldest) this.prefetchedUrls.delete(oldest);
    }

    this.prefetchedUrls.add(url);
    this.prefetchedQueue.push(url);

    const safeUrl = this.sanitizeUrl(url);

    if(
      this.config.enableSpeculationRules &&
      typeof HTMLScriptElement !== 'undefined' &&
      HTMLScriptElement.supports &&
      HTMLScriptElement.supports('speculationrules')
    ) {
      this.injectSpeculationRule(safeUrl, eagerness);
      return;
    }

    try {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = safeUrl;
      link.as = 'document';
      document.head.appendChild(link);
      return;
    } catch { }

    if(typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => {
        void fetch(safeUrl, {priority: 'low' as any, credentials: 'include'}).catch(() => { });
      });
    }
  }

  private injectSpeculationRule (url: string, eagerness: string): void {
    try {
      const script = document.createElement('script');
      script.type = 'speculationrules';
      script.textContent = JSON.stringify({
        prerender: [
          {
            source: 'list',
            urls: [url],
            eagerness,
          },
        ],
      });
      document.head.appendChild(script);
    } catch { }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 8. MULTI-PURPOSE BROADCAST ENGINE (Auth, Keyed State, Origin-Scoped)
  // ─────────────────────────────────────────────────────────────────────────────

  private initCrossTabSync (): void {
    const channelName = `${this.config.storagePrefix}tab_sync`;

    if(typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel(channelName);
        this.broadcastChannel.onmessage = (event) => {
          if(!event.data) return;
          this.handleIncomingBroadcast(event.data);
        };
        return;
      } catch { }
    }

    // Fallback: window storage event
    window.addEventListener('storage', (e) => {
      if(e.key === channelName && e.newValue) {
        try {
          const payload = JSON.parse(e.newValue);
          this.handleIncomingBroadcast(payload);
        } catch { }
      }
    });
  }

  private handleIncomingBroadcast (payload: BroadcastPayload): void {
    if(!payload || payload.senderId === this.tabId) return;

    // Handle universal navigation redirect
    if(payload.action === 'REDIRECT' && payload.data?.target) {
      void this.navigate(payload.data.target, {replace: true});
    }

    // Notify registered listeners
    for(const listener of this.broadcastListeners) {
      try {
        listener(payload);
      } catch(e) {
        console.error('[Navigo] Error in broadcast listener:', e);
      }
    }

    // Dispatch DOM event for same-window components
    window.dispatchEvent(
      new CustomEvent('navigo_broadcast', {
        detail: payload,
      })
    );
  }

  /**
   * Broadcasts a message, auth change, or keyed state update to all open tabs for this origin.
   *
   * @param actionOrPayload - Action string or full BroadcastPayload
   * @param data - Optional payload data
   * @param options - Additional options (key, fromRoute)
   */
  public broadcast<T = any> (
    actionOrPayload: string | Partial<BroadcastPayload<T>>,
    data?: T,
    options: {key?: string; fromRoute?: string;} = {}
  ): void {
    const fromRoute =
      options.fromRoute || (typeof window !== 'undefined' ? window.location.pathname : '/');

    let payload: BroadcastPayload<T>;

    if(typeof actionOrPayload === 'string') {
      // Check if it's a URL path intended for redirect
      if(actionOrPayload.startsWith('/') || actionOrPayload.startsWith('http')) {
        payload = {
          action: 'REDIRECT',
          data: {target: this.sanitizeUrl(actionOrPayload)} as any,
          fromRoute,
          senderId: this.tabId,
          timestamp: Date.now(),
        };
      } else {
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
      payload = {
        action: actionOrPayload.action || 'CUSTOM',
        key: actionOrPayload.key || options.key,
        data: actionOrPayload.data !== undefined ? actionOrPayload.data : data,
        fromRoute: actionOrPayload.fromRoute || fromRoute,
        senderId: this.tabId,
        timestamp: Date.now(),
      };
    }

    // 1. Dispatch through BroadcastChannel
    if(this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(payload);
      } catch { }
    } else if(typeof window !== 'undefined') {
      try {
        const channelKey = `${this.config.storagePrefix}tab_sync`;
        window.localStorage.setItem(channelKey, JSON.stringify(payload));
        setTimeout(() => {
          try {
            window.localStorage.removeItem(channelKey);
          } catch { }
        }, 500);
      } catch { }
    }

    // 2. Dispatch locally in current tab as well so current components sync immediately
    if(typeof window !== 'undefined') {
      for(const listener of this.broadcastListeners) {
        try {
          listener(payload);
        } catch { }
      }
      window.dispatchEvent(
        new CustomEvent('navigo_broadcast', {
          detail: payload,
        })
      );
    }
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
   * Convenience helper to broadcast authentication state changes (e.g. login, logout).
   */
  public broadcastAuth (state: 'logged_in' | 'logged_out', sessionData?: any): void {
    this.broadcast('AUTH_CHANGE', sessionData, {key: state});
  }

  /**
   * Cleans outdated cache entries and stale temporary storage items.
   */
  public cleanupStaleData (): void {
    if(typeof window === 'undefined') return;
    try {
      const now = Date.now();
      const maxAge = 24 * 60 * 60 * 1000; // 24 hours
      const toRemove: string[] = [];

      for(let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if(key && key.startsWith(this.config.storagePrefix)) {
          try {
            const raw = window.localStorage.getItem(key);
            if(raw) {
              const item = JSON.parse(raw);
              if(item && item.timestamp && now - item.timestamp > maxAge) {
                toRemove.push(key);
              }
            }
          } catch { }
        }
      }
      toRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch { }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 9. INTERNAL SESSION HISTORY STACK & INTELLIGENT BACK
  // ─────────────────────────────────────────────────────────────────────────────

  private initHistoryTracker (): void {
    const stackKey = `${this.config.storagePrefix}history_stack`;
    const stored = this.storage.getItem(stackKey);
    if(stored) {
      try {
        this.historyStack = JSON.parse(stored);
      } catch { }
    }

    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if(this.historyStack.length === 0 || this.historyStack[this.historyStack.length - 1] !== current) {
      this.pushToHistoryStack(current);
    }

    window.addEventListener('popstate', () => {
      const now = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      this.pushToHistoryStack(now);
    });
  }

  private pushToHistoryStack (url: string): void {
    if(this.historyStack[this.historyStack.length - 1] === url) return;
    this.historyStack.push(url);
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

  public matchRoutePattern (
    pattern: string,
    pathname: string
  ): {matches: boolean; params: RouteParams;} {
    const cleanPattern = pattern.split('?')[0].split('#')[0];
    const cleanPath = pathname.split('?')[0].split('#')[0];

    if(cleanPattern === cleanPath) {
      return {matches: true, params: {}};
    }

    if(cleanPattern.endsWith('/*')) {
      const prefix = cleanPattern.slice(0, -2);
      if(cleanPath === prefix || cleanPath.startsWith(`${prefix}/`)) {
        return {matches: true, params: {}};
      }
    }

    const patternSegments = cleanPattern.split('/').filter(Boolean);
    const pathSegments = cleanPath.split('/').filter(Boolean);

    if(patternSegments.length !== pathSegments.length) {
      return {matches: false, params: {}};
    }

    const params: RouteParams = {};

    for(let i = 0; i < patternSegments.length; i++) {
      const pSeg = patternSegments[i];
      const uSeg = pathSegments[i];

      if(pSeg.startsWith(':')) {
        params[pSeg.slice(1)] = decodeURIComponent(uSeg);
      } else if(pSeg === '*') {
        continue;
      } else if(pSeg !== uSeg) {
        return {matches: false, params: {}};
      }
    }

    return {matches: true, params};
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 11. QUERY STRING BUILDER & BREADCRUMBS
  // ─────────────────────────────────────────────────────────────────────────────

  public buildQueryString (params: QueryParams): string {
    const searchParams = new URLSearchParams();

    for(const [key, value] of Object.entries(params)) {
      if(value === undefined || value === null) continue;

      if(Array.isArray(value)) {
        for(const item of value) {
          if(item !== undefined && item !== null) {
            searchParams.append(key, String(item));
          }
        }
      } else {
        searchParams.set(key, String(value));
      }
    }

    const qs = searchParams.toString();
    return qs ? `?${qs}` : '';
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

  /**
   * Pushes a new origin onto the origin stack in safe storage.
   * Stores a JSON‑encoded array; the newest entry is at the end.
   */
  private pushOrigin (origin: string): void {
    const existing = this.storage.getItem(this.originKey);
    let stack: string[] = [];
    if(existing) {
      try {stack = JSON.parse(existing);} catch { /* ignore malformed */}
    }
    // Ensure we don't store auth routes.
    const isAuth = this.config.authRoutes.some((route) => origin === route || origin.startsWith(`${route}?`) || origin.startsWith(`${route}/`));
    if(isAuth) return;
    stack.push(origin);
    this.storage.setItem(this.originKey, JSON.stringify(stack));
  }

  /**
   * Retrieves the most recent origin from the stack without removing it.
   */
  private peekOrigin (): string | null {
    const stored = this.storage.getItem(this.originKey);
    if(!stored) return null;
    try {
      const stack: string[] = JSON.parse(stored);
      if(stack.length === 0) return null;
      return stack[stack.length - 1];
    } catch {return null;}
  }

  /**
   * Removes the most recent origin from the stack.
   */
  private popOrigin (): void {
    const stored = this.storage.getItem(this.originKey);
    if(!stored) return;
    try {
      const stack: string[] = JSON.parse(stored);
      stack.pop();
      if(stack.length === 0) {
        this.storage.removeItem(this.originKey);
      } else {
        this.storage.setItem(this.originKey, JSON.stringify(stack));
      }
    } catch {
      this.storage.removeItem(this.originKey);
    }
  }
}