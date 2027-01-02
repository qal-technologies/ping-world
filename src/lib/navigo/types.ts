/**
 * Navigo - Next-Generation Zero-Dependency Navigation & Route Security Engine
 * Universal TypeScript Types & JSDoc Definitions
 * 
 * Built by PingWorld Engineering as an open, universal, framework-agnostic navigation standard.
 * 
 * @packageDocumentation
 */

/**
 * Valid navigation destination: relative path string, absolute URL string, or URL instance.
 * @example '/dashboard', 'https://example.com/checkout', new URL('/settings', window.location.origin)
 */
export type NavigationTarget = string | URL;

/**
 * Extracted dynamic path parameters from route matching.
 * @example For pattern `/user/:id/posts/:slug`, params is `{ id: '123', slug: 'first-post' }`
 */
export interface RouteParams {
  [key: string]: string;
}

/**
 * Dynamic URL query parameters supporting primitive types, arrays, numbers, and booleans.
 * @example `{ page: 1, filter: ['active', 'pending'], sort: 'asc' }`
 */
export interface QueryParams {
  [key: string]: string | number | boolean | Array<string | number | boolean> | undefined | null;
}

/**
 * Serialized form field values for safe input preservation.
 */
export interface FormStateRecord {
  [fieldIdOrName: string]: string | boolean | number | string[];
}

/**
 * Stored snapshot of form input state for a specific route.
 */
export interface PreservedFormState {
  route: string;
  timestamp: number;
  fields: FormStateRecord;
}

/**
 * Stored snapshot of user's last visited location.
 */
export interface LastLocationRecord {
  pathname: string;
  search: string;
  hash: string;
  timestamp: number;
  scrollY?: number;
}

/**
 * Router adapter for seamless client SPA integration (Next.js, React Router, TanStack Router).
 */
export interface NavigoRouterAdapter {
  push: (url: string) => void | Promise<any>;
  replace: (url: string) => void | Promise<any>;
}

/**
 * Options configuring individual navigation actions.
 */
export interface NavigationOptions {
  /**
   * Replace current browser history entry instead of pushing a new entry.
   * @default false
   */
  replace?: boolean;

  /**
   * Automatically save current page as the resume target before navigating.
   * Ideal when sending users to authentication, login, or gate screens.
   * @default false
   */
  saveOrigin?: boolean;

  /**
   * Fallback URL destination if navigation is blocked by a guard or target is unavailable.
   * @default '/'
   */
  fallback?: string;

  /**
   * Custom state object saved in History API state.
   */
  state?: Record<string, any>;

  /**
   * Force full page window reload instead of SPA soft routing.
   * @default false
   */
  hard?: boolean;

  /**
   * Explicitly opt into a full-document external HTTP(S) destination.
   * Internal same-origin navigation remains the default.
   * @default false
   */
  external?: boolean;

  /**
   * Post-navigation scrolling behavior. Set to `false` to preserve current scroll position.
   * @default 'auto'
   */
  scroll?: ScrollBehavior | false;

  /**
   * Ad-hoc guard for this specific navigation event.
   * Return `true` or a Promise resolving to `true` to allow, or `false` to cancel.
   */
  guard?: boolean | (() => boolean | Promise<boolean>);

  /**
   * Query parameters to append to the destination URL.
   */
  params?: QueryParams;

  /**
   * Custom metadata passed to navigation interceptors (`beforeEach`, `afterEach`).
   */
  meta?: Record<string, any>;

  /**
   * If true, captures form inputs on current page before departing.
   * @default false
   */
  preserveForm?: boolean;

  /**
   * If true, attempts to restore previously saved form input progress upon landing.
   * @default false
   */
  restoreForm?: boolean;
}

/**
 * Route guard handler callback function.
 * @param to - Destination URL path
 * @param from - Origin URL path
 * @param context - Optional runtime context metadata
 * @returns `true` to allow, `false` to block, or a redirect URL string (e.g. `'/login'`)
 */
export type RouteGuardHandler = (
  to: string,
  from: string,
  context?: Record<string, any>
) => boolean | Promise<boolean> | string;

/**
 * Pattern-based route security rule definition.
 */
export interface SecureRouteRule {
  /**
   * Single path pattern or array of patterns supporting wildcards and params.
   * @example `'/settings/*'`, `['/admin', '/admin/*']`, `'/dashboard/:id'`
   */
  pattern: string | string[];

  /**
   * Guard condition (boolean or synchronous/asynchronous handler).
   */
  guard: boolean | RouteGuardHandler;

  /**
   * Fallback destination URL when access is denied.
   * @default '/login'
   */
  fallback?: string;

  /**
   * Optional callback triggered when navigation is denied.
   */
  onDenied?: (to: string, from: string) => void;

  /**
   * Optional passkey or required identifier for keyed security.
   */
  requiredKey?: string | string[];
}

/**
 * Navigation interceptor hook callback.
 */
export type NavigationHook = (
  to: string,
  from: string,
  options?: NavigationOptions
) => void | boolean | Promise<void | boolean>;

/**
 * Structured breadcrumb item representation for UI and SEO schemas.
 */
export interface NavigoBreadcrumb {
  /** User-facing label */
  label: string;
  /** Relative or absolute URL destination */
  href: string;
  /** Whether this item represents the active page */
  isCurrent: boolean;
}

/**
 * Broadcast message payload structure supporting state sync and event distribution across tabs.
 */
export interface BroadcastPayload<T = any> {
  /** High-level action name (e.g. 'AUTH_CHANGE', 'STATE_UPDATE', 'REDIRECT', 'CUSTOM') */
  action: string;
  /** Optional specific state key (e.g. 'user', 'displayName', 'theme') */
  key?: string;
  /** Optional data payload (object, array, primitive) */
  data?: T;
  /** Originating route where the broadcast was sent */
  fromRoute?: string;
  /** Unique sender tab identifier to suppress echo */
  senderId?: string;
  /** Millisecond timestamp when emitted */
  timestamp: number;
}

/**
 * Filter criteria when listening to broadcasts.
 */
export interface BroadcastFilter {
  /** Action or list of actions to listen for */
  action?: string | string[];
  /** Key or list of keys to filter for */
  key?: string | string[];
  /** Optional filter to only receive broadcasts originating from specific routes */
  fromRoute?: string;
}

/**
 * Bot and crawler classifications.
 */
export type BotClassification =
  | 'search_engine'
  | 'ai_crawler'
  | 'social_crawler'
  | 'unauthorized_scraper'
  | 'unknown_bot'
  | 'human';

/**
 * Intelligence inspection report for a user-agent.
 */
export interface BotDetectionResult {
  isBot: boolean;
  classification: BotClassification;
  botName?: string;
  shouldIndex: boolean;
  shouldFollow: boolean;
  isAiAgent: boolean;
  anomalyScore: number;
  reasons: string[];
}

/**
 * Options for server-side route lockdown and stealth mode.
 */
export interface ServerLockOptions {
  /**
   * Mode of lockdown:
   * - `'block'`: Explicit HTTP 403 Forbidden
   * - `'ghost'`: Stealth HTTP 404 Decoy (appears completely non-existent to scanners)
   * - `'noindex'`: Accessible to humans but hidden from search engines via headers
   * - `'redirect'`: Server-side HTTP redirect
   * @default 'ghost'
   */
  mode?: 'block' | 'ghost' | 'noindex' | 'redirect';

  /**
   * Target destination if mode is `'redirect'`.
   * @default '/'
   */
  redirectTo?: string;

  /**
   * Secret authorization passkey (or array of valid passkeys for key rotation) to bypass the lock.
   * Compared using a bounded WebCrypto digest comparison. This is not a replacement for a mature authentication system.
   */
  passKey?: string | string[];

  /**
   * Custom verification callback function to validate incoming passkey or tokens.
   */
  verifyPasskey?: (providedKey: string, request: any) => boolean | Promise<boolean>;

  /**
   * Custom header key to check for the passKey.
   * @default 'x-navigo-key'
   */
  keyHeaderName?: string;

  /**
   * Plain-text message when blocked; HTML responses escape this value.
   */
  customMessage?: string;

  /**
   * Deprecated: User-Agent claims never bypass a route lock. Verify crawler IPs separately if crawler access is required.
   * @deprecated No effect on authorization.
   */
  allowSearchEngines?: boolean;

  /**
   * Deprecated: User-Agent claims never bypass a route lock. Configure public documentation separately.
   * @deprecated No effect on authorization.
   */
  allowAiCrawlers?: boolean;
}

/**
 * Global configuration options to initialize or customize Navigo for ANY framework or project.
 */
export interface NavigoConfig {
  /**
   * Application mount path used by the standalone navigation engine.
   * Destinations are normalized beneath this path exactly once.
   * @default '/'
   */
  basePath?: string;

  /**
   * Default login route for authentication redirects.
   * @default '/login'
   */
  defaultLoginRoute?: string;

  /**
   * Default registration route.
   * @default '/register'
   */
  defaultRegisterRoute?: string;

  /**
   * Default fallback / home destination.
   * @default '/'
   */
  defaultHomeRoute?: string;

  /**
   * Array of route patterns that should never be saved as return origins.
   * @default ['/login', '/register', '/reset-password']
   */
  authRoutes?: string[];

  /**
   * Storage key prefix for tab-scoped session storage and memory fallback.
   * @default 'navigo_'
   */
  storagePrefix?: string;

  /**
   * Maximum history stack depth tracked internally.
   * @default 50
   */
  maxStackDepth?: number;

  /**
   * Enable or disable cross-tab synchronization.
   * @default true
   */
  enableCrossTabSync?: boolean;

  /**
   * Enable or disable browser Speculation Rules API prefetching.
   * @default true
   */
  enableSpeculationRules?: boolean;

  /**
   * When true, disables all speculative prefetching if user has enabled browser Data Saver
   * or is on a 2G/slow cellular connection.
   * @default true
   */
  prefetchDataSaverAware?: boolean;

  /**
   * Maximum number of URLs stored in the prefetch cache to prevent memory leaks.
   * @default 50
   */
  prefetchMaxEntries?: number;

  /**
   * Opt-in: When true, automatically remembers user's last visited location in the app.
   * Disabled by default to respect privacy and storage cleanliness.
   * @default false
   */
  rememberLastLocation?: boolean;

  /**
   * Storage key for last location record.
   * @default 'navigo_last_loc'
   */
  lastLocationStorageKey?: string;

  /**
   * Opt-in: When true, allows form inputs tagged with `id`, `name`, or `data-navigo-preserve`
   * to be safely saved and restored upon navigation return.
   * Sensitive fields (password, credit cards, tokens) are strictly excluded.
   * @default false
   */
  preserveFormInputs?: boolean;

  /**
   * Storage key for preserved form input state.
   * @default 'navigo_form_state'
   */
  formStateStorageKey?: string;

  /**
   * Custom regex patterns of input names/ids that should NEVER be captured for security.
   */
  sensitiveInputPatterns?: RegExp[];

  /**
   * Production site domain used for canonical URLs and SEO breadcrumbs.
   * @default typeof window !== 'undefined' ? window.location.origin : 'https://example.com'
   */
  siteDomain?: string;
}

/**
 * Options for automatic discovery files (robots.txt, llms.txt, a-catalog.json).
 */
export interface NavigoDiscoveryOptions {
  siteDomain?: string;
  appName?: string;
  appDescription?: string;
  documentationUrl?: string;
  sitemapUrl?: string;
  disallowedPaths?: string[];
  publicTools?: Array<{
    id: string;
    name: string;
    route: string;
    description: string;
    inputFormats?: string[];
    outputFormats?: string[];
  }>;
}

/**
 * Configuration options for the optional Next.js, Express, and Web Server Middleware / Proxy.
 */
export interface NavigoMiddlewareConfig {
  /**
   * Whether to block explicitly recognized automation/scanner User-Agent signatures. This is opt-in and is not an authorization mechanism.
   * @default false
   */
  blockScrapers?: boolean;

  /**
   * Array of route prefixes that should receive `X-Robots-Tag: noindex, nofollow, noarchive`.
   * @example `['/settings', '/admin', '/api/internal']`
   * @default []
   */
  noIndexPaths?: string[];

  /**
   * Specific paths locked behind server stealth mode or passkey.
   */
  lockedPaths?: Record<string, ServerLockOptions>;

  /**
   * Whether to inject modern enterprise security headers (COOP, HSTS, XFO, nosniff, Referrer-Policy).
   * @default true
   */
  securityHeaders?: boolean;

  /**
   * Whether to allow AI search and reasoning engines (Perplexity, ChatGPT, Claude) to crawl.
   * @default true
   */
  allowAiCrawlers?: boolean;

  /**
   * Custom domain override for canonical headers.
   */
  siteDomain?: string;

  /**
   * When true, automatically intercepts and serves `/robots.txt`, `/llms.txt`,
   * and `/.well-known/a-catalog.json` dynamically without requiring static disk files.
   * @default false
   */
  serveDiscovery?: boolean;

  /**
   * Custom options for dynamic discovery routes.
   */
  discoveryOptions?: NavigoDiscoveryOptions;
}

/**
 * Alias for Next.js 16+ `src/proxy.ts` configuration.
 */
export type NavigoProxyConfig = NavigoMiddlewareConfig;
