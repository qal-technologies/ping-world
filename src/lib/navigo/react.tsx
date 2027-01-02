'use client';

/**
 * Navigo React - Seamless React & Next.js Integration Components & Hooks
 *
 * Provides:
 * - `<NavigoProvider>`: Plug-and-play provider that auto-registers Next.js router adapter into Navigo.
 * - `useNavigo()`: Reactive navigation hook with return tracking, guards, and breadcrumbs.
 * - `useNavigoBroadcast()`: Reactive hook for sending/receiving origin-scoped cross-tab and in-memory broadcasts.
 * - `useFormPreservation()`: Hook for automatic form progress capture & restoration.
 * - `useLastLocation()`: Hook for tracking and resuming the user's last visited page.
 * - `<NavigoLink>`: Smart, zero-dependency prefetching link component.
 * - `<NavigoGuard>`: Declarative security wrapper for components, layouts, & pages (with auto-unlock on auth broadcast).
 *
 * @packageDocumentation
 */

import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
  Suspense,
  useRef,
  forwardRef,
  createContext,
  useContext,
  type AnchorHTMLAttributes,
  type ReactNode,
} from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { NavigoCore } from './core';
import { NavigationEngine } from '@ping-world/navigo/engine';
import type { NavigationAdapter } from '@ping-world/navigo/types';
import { createBrowserStoragePort } from '@ping-world/navigo/browser';
import { createNextNavigationAdapter } from './nextAdapter';
import { isUnsafeNavigationScheme, resolveNavigationTarget } from '@ping-world/navigo/url';
import { Navigo } from './router';
import type {
  BroadcastFilter,
  BroadcastPayload,
  NavigoBreadcrumb,
  NavigoConfig,
  NavigationOptions,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
// <NavigoProvider> PLUG-AND-PLAY PROVIDER
// ─────────────────────────────────────────────────────────────────────────────

export interface NavigoProviderProps {
  children: ReactNode;
  config?: Partial<NavigoConfig>;
  /** Optional custom host-router adapter. When omitted, the Next.js adapter is installed. */
  adapter?: NavigationAdapter & { dispose?: () => void };
}

const NavigoEngineContext = createContext<NavigationEngine | null>(null);

/**
 * Read-only query-string view returned by useNavigo. It intentionally exposes
 * no mutating URLSearchParams methods; values are a detached URL snapshot.
 */
export type NavigoSearchParams = Pick<
  URLSearchParams,
  'get' | 'getAll' | 'has' | 'forEach' | 'entries' | 'keys' | 'values' | 'toString'
> & {
  [Symbol.iterator]: URLSearchParams[typeof Symbol.iterator];
};

/**
 * Installs the framework-independent NavigationEngine with a commit-aware
 * Next.js App Router adapter. The old facade remains available during migration.
 */
/**
 * Keeps the Next.js route observer isolated behind Suspense. A global
 * useSearchParams call must not force every statically rendered page (including
 * /404) into a client-rendering bailout.
 */
function NavigoRouteObserver({ engine }: { engine: NavigationEngine | null }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ?? '';

  useEffect(() => {
    if (!engine) return;
    const currentPath = pathname || window.location.pathname;
    const url = `${currentPath}${search ? `?${search}` : ''}${window.location.hash}`;
    window.dispatchEvent(new CustomEvent('navigo:next-route-change', { detail: { url } }));
  }, [engine, pathname, search]);

  return null;
}

export function NavigoProvider({ children, config, adapter: suppliedAdapter }: NavigoProviderProps) {
  const router = useRouter();
  const [engine, setEngine] = useState<NavigationEngine | null>(null);

  useEffect(() => {
    Navigo.configure(config ?? {});
    const adapter = suppliedAdapter ?? createNextNavigationAdapter(router);
    const runtime = new NavigationEngine({
      origin: window.location.origin,
      defaultRoute: config?.defaultHomeRoute ?? '/',
      basePath: config?.basePath ?? '/',
      storage: createBrowserStoragePort(),
      storagePrefix: config?.storagePrefix ?? 'navigo:',
      maxHistoryEntries: config?.maxStackDepth ?? 50,
      adapter,
    });

    Navigo.setEngine(runtime);
    setEngine(runtime);

    return () => {
      Navigo.setEngine(null, runtime);
      runtime.dispose();
    };
  }, [router, suppliedAdapter, config?.basePath, config?.defaultHomeRoute, config?.maxStackDepth, config?.storagePrefix]);

  return (
    <NavigoEngineContext.Provider value={engine}>
      {!suppliedAdapter ? (
        <Suspense fallback={null}>
          <NavigoRouteObserver engine={engine} />
        </Suspense>
      ) : null}
      {children}
    </NavigoEngineContext.Provider>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// useNavigo() HOOK
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Return type for the `useNavigo()` hook.
 */
export interface UseNavigoReturn {
  /** Current URL pathname (e.g. '/dashboard') */
  pathname: string | null;
  /** Next.js ReadonlyURLSearchParams */
  searchParams: NavigoSearchParams;
  /** Full current URL string including search and hash */
  currentUrl: string;
  /** Whether the user can navigate back within the internal app session */
  canGoBack: boolean;
  /** Computed hierarchical breadcrumb trail for current pathname */
  breadcrumbs: NavigoBreadcrumb[];
  /** Navigate to target path/URL with guard validation and router push */
  navigate: (to: string, options?: NavigationOptions) => Promise<boolean>;
  /** Replace current history entry with target path/URL */
  replace: (to: string, options?: NavigationOptions) => Promise<boolean>;
  /** Navigate back in app history or fallback */
  back: (fallback?: string) => Promise<void>;
  /** Save current or custom URL as resume target in safe storage */
  saveOrigin: (customOrigin?: string) => void;
  /** Retrieve stored resume target or fallback */
  getOrigin: (fallback?: string) => string;
  /** Resume navigation back to stored origin (clears on consume) */
  resume: (fallback?: string, options?: NavigationOptions) => Promise<void>;
  /** Clear saved resume target */
  clearOrigin: () => void;
  /** Speculatively prefetch a route using Speculation Rules or prefetch links */
  prefetch: (url: string) => void;
  /** Capture form input progress on current page */
  saveFormState: (target?: string | HTMLElement) => boolean;
  /** Restore previously preserved form input progress and clear from storage */
  restoreFormState: (target?: string | HTMLElement) => boolean;
  /** Clear stored form progress */
  clearFormState: (route?: string) => void;
  /** Track user's current location to memory/storage */
  trackLastLocation: () => void;
  /** Retrieve user's last remembered location */
  getLastLocation: (fallback?: string) => string;
  /** Resume navigation back to last remembered location */
  resumeLastLocation: (
    fallback?: string,
    options?: NavigationOptions,
  ) => Promise<boolean>;
  broadcast: <T = any>(
    actionOrPayload: string | Partial<BroadcastPayload<T>>,
    data?: T,
    options?: { key?: string; fromRoute?: string },
  ) => void;
  onBroadcast: <T = any>(
    filter: string | BroadcastFilter,
    callback: (message: BroadcastPayload<T>) => void,
  ) => () => void;
  broadcastAuth: (state: 'logged_in' | 'logged_out') => void;
}

/**
 * Primary React hook for Navigo.
 * Syncs seamlessly with Next.js router while providing safe back-navigation,
 * smart origin tracking, form progress preservation, cross-tab broadcasts, and route guards.
*
* @example
* ```tsx
* import { useNavigo } from '@/lib/navigo';
*
* export function UserMenu() {
*   const { navigate, saveOrigin, resume } = useNavigo();
*
*   const handleLoginClick = () => {
*     saveOrigin();
*     navigate('/login');
*   };
*
*   return <button onClick={handleLoginClick}>Sign In</button>;
* }
* ```
*/
export function useNavigo(): UseNavigoReturn {
  const pathname = usePathname();
  const engine = useContext(NavigoEngineContext);
  const core = NavigoCore.getInstance();
  const [currentUrl, setCurrentUrl] = useState<string>(() =>
    typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : '/'
  );
  const searchParams = useMemo(() => {
    const queryStart = currentUrl.indexOf('?');
    if (queryStart < 0) return new URLSearchParams();
    const hashStart = currentUrl.indexOf('#', queryStart);
    return new URLSearchParams(
      currentUrl.slice(queryStart + 1, hashStart < 0 ? undefined : hashStart),
    );
  }, [currentUrl]);
  const [, setHistoryRevision] = useState(0);

  useEffect(() => {
    const handleNavigation = () => {
      setCurrentUrl(`${window.location.pathname}${window.location.search}${window.location.hash}`);
    };
    window.addEventListener('popstate', handleNavigation);
    window.addEventListener('hashchange', handleNavigation);
    window.addEventListener('navigo:next-route-change', handleNavigation);
    window.addEventListener('navigo_navigate', handleNavigation);
    handleNavigation();
    return () => {
      window.removeEventListener('popstate', handleNavigation);
      window.removeEventListener('hashchange', handleNavigation);
      window.removeEventListener('navigo:next-route-change', handleNavigation);
      window.removeEventListener('navigo_navigate', handleNavigation);
    };
  }, [pathname]);

  useEffect(() => {
    if (!engine) return;
    return engine.subscribe(() => setHistoryRevision(revision => revision + 1));
  }, [engine]);

  const navigate = useCallback(
    async (to: string, options: NavigationOptions = {}) => Navigo.to(to, options),
    []
  );

  const replace = useCallback(
    async (to: string, options: NavigationOptions = {}) => Navigo.replace(to, options),
    []
  );

  const back = useCallback(
    async (fallback?: string) => { await Navigo.back(fallback); },
    []
  );

  const saveOrigin = useCallback(
    (customOrigin?: string) => Navigo.saveOrigin(customOrigin || currentUrl),
    [currentUrl]
  );

  const getOrigin = useCallback(
    (fallback?: string) => Navigo.getOrigin(fallback),
    []
  );

  const resume = useCallback(
    async (fallback?: string, options: NavigationOptions = {}) => { await Navigo.resume(fallback, options); },
    []
  );

  const clearOrigin = useCallback(() => Navigo.clearOrigin(), []);

  const prefetch = useCallback((url: string) => {
    if (!engine?.prefetch(url)) core.prefetch(url);
  }, [core, engine]);

  const saveFormState = useCallback(
    (target?: string | HTMLElement) => core.saveFormState(target),
    [core]
  );

  const restoreFormState = useCallback(
    (target?: string | HTMLElement) => core.restoreFormState(target),
    [core]
  );

  const clearFormState = useCallback((route?: string) => core.clearFormState(route), [core]);
  const trackLastLocation = useCallback(() => core.trackLastLocation(), [core]);
  const getLastLocation = useCallback((fallback?: string) => core.getLastLocation(fallback), [core]);
  const resumeLastLocation = useCallback(
    async (fallback?: string, options: NavigationOptions = {}) => Navigo.resumeLastLocation(fallback, options),
    []
  );

  const broadcast = useCallback(
    <T = any>(
      actionOrPayload: string | Partial<BroadcastPayload<T>>,
      data?: T,
      options?: { key?: string; fromRoute?: string }
    ) => core.broadcast(actionOrPayload, data, options),
    [core]
  );

  const onBroadcast = useCallback(
    <T = any>(
      filter: string | BroadcastFilter,
      callback: (message: BroadcastPayload<T>) => void
    ) => core.onBroadcast(filter, callback),
    [core]
  );

  const broadcastAuth = useCallback(
    (state: 'logged_in' | 'logged_out') => core.broadcastAuth(state),
    [core]
  );

  const canGoBack = engine ? engine.getSnapshot().canGoBack : core.canGoBack();
  const breadcrumbs = core.generateBreadcrumbs(pathname || '/');

  return {
    pathname,
    searchParams,
    currentUrl,
    canGoBack,
    breadcrumbs,
    navigate,
    replace,
    back,
    saveOrigin,
    getOrigin,
    resume,
    clearOrigin,
    prefetch,
    saveFormState,
    restoreFormState,
    clearFormState,
    trackLastLocation,
    getLastLocation,
    resumeLastLocation,
    broadcast,
    onBroadcast,
    broadcastAuth,
  };
}


/**
 * Next.js App Router-compatible facade that sends push, replace, back, forward,
 * refresh and prefetch actions through Navigo's engine and host adapter.
 */
export function useNavigoRouter(): ReturnType<typeof useRouter> {
  const router = useRouter();
  const { navigate, replace, back, prefetch: navigoPrefetch } = useNavigo();

  return useMemo<ReturnType<typeof useRouter>>(
    () => ({
      ...router,
      push: (href, options) => {
        void navigate(href, { scroll: options?.scroll === false ? false : 'auto' });
      },
      replace: (href, options) => {
        void replace(href, { scroll: options?.scroll === false ? false : 'auto' });
      },
      back: () => {
        void back();
      },
      forward: () => {
        void Navigo.forward();
      },
      refresh: () => {
        void Navigo.refresh();
      },
      prefetch: (href) => {
        navigoPrefetch(href);
      },
    }),
    [router, navigate, replace, back, navigoPrefetch],
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// useNavigoBroadcast() HOOK
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Reactive hook for listening and sending broadcasts across tabs and components.
 *
 * Scoped strictly to the same origin.
 * Automatically unsubscribes on unmount to prevent memory leaks.
 *
 * @example
 * ```tsx
 * const { lastMessage, broadcast } = useNavigoBroadcast('AUTH_CHANGE', (msg) => {
 *   if (msg.key === 'logged_in') {
 *     refreshUser();
 *   }
 * });
 * ```
 */
export function useNavigoBroadcast<T = any>(
  filter?: string | BroadcastFilter,
  onReceive?: (message: BroadcastPayload<T>) => void
) {
  const core = NavigoCore.getInstance();
  const [lastMessage, setLastMessage] = useState<BroadcastPayload<T> | null>(null);

  useEffect(() => {
    if (!filter) return;

    const unsubscribe = core.onBroadcast<T>(filter, (msg) => {
      setLastMessage(msg);
      if (onReceive) onReceive(msg);
    });

    return () => {
      unsubscribe();
    };
  }, [core, filter, onReceive]);

  const broadcast = useCallback(
    (
      actionOrPayload: string | Partial<BroadcastPayload<T>>,
      data?: T,
      options?: { key?: string; fromRoute?: string }
    ) => {
      core.broadcast(actionOrPayload, data, options);
    },
    [core]
  );

  return {
    lastMessage,
    data: lastMessage?.data,
    broadcast,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// USE FORM PRESERVATION HOOK
// ─────────────────────────────────────────────────────────────────────────────

export interface UseFormPreservationOptions {
  /** Form selector string or container ref (defaults to document) */
  selector?: string;
  /** Automatically restore saved inputs when the component mounts (default: true) */
  autoRestore?: boolean;
  /** Automatically save input state when the component unmounts (default: false) */
  autoSaveOnUnmount?: boolean;
};


/**
 * Hook for capturing and restoring form input progress on long forms or multi-step flows.
 *
 * @example
 * ```tsx
 * import { useFormPreservation } from '@/lib/navigo';
 *
 * export function MultiStepForm() {
 *   const { save, restore } = useFormPreservation({ autoRestore: true, autoSaveOnUnmount: true });
 *
 *   return (
 *     <form id="checkout-form">
 *       <input id="fullName" placeholder="Your name" />
 *       <button type="button" onClick={() => save()}>Save Progress</button>
 *     </form>
 *   );
 * }
 * ```
 */
export function useFormPreservation(options: UseFormPreservationOptions = {}) {
  const { selector, autoRestore = true, autoSaveOnUnmount = false } = options;
  const core = NavigoCore.getInstance();

  useEffect(() => {
    if (autoRestore) {
      const frame = requestAnimationFrame(() => core.restoreFormState(selector));
      return () => cancelAnimationFrame(frame);
    }
  }, [autoRestore, core, selector]);

  useEffect(() => {
    return () => {
      if (autoSaveOnUnmount) {
        core.saveFormState(selector);
      }
    };
  }, [autoSaveOnUnmount, core, selector]);

  const save = useCallback(() => core.saveFormState(selector), [core, selector]);
  const restore = useCallback(() => core.restoreFormState(selector), [core, selector]);
  const clear = useCallback(() => core.clearFormState(), [core]);

  return { save, restore, clear };
}

function getInternalNavigoPathname(href: string): string | null {
  if (isUnsafeNavigationScheme(href) || !href.trim() || href.startsWith('#')) return null;
  if (href.startsWith('/') && !href.startsWith('//')) return href.split(/[?#]/, 1)[0] || '/';
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(href, window.location.href);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === window.location.origin
      ? url.pathname
      : null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// <NavigoLink>
// ─────────────────────────────────────────────────────────────────────────────

export interface NavigoLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Destination route path or URL */
  href: string;
  /** If true, replaces current history entry instead of pushing a new one */
  replace?: boolean;
  /** If true, saves the current page as origin before navigating (useful for Login links) */
  saveOrigin?: boolean;
  /** If true, preserves form input values on current page before navigating */
  preserveForm?: boolean;
  /** If true, attempts to restore form input progress on target page */
  restoreForm?: boolean;
  /** Safe fallback URL if an internal route guard fails */
  fallback?: string;
  /** Explicitly allow full-document external HTTP(S) navigation (default false). */
  external?: boolean;
  /** Inline guard: boolean or async evaluation function */
  guard?: boolean | (() => boolean | Promise<boolean>);
  /** Automatically prefetch the route when the link is hovered or touched (default: true) */
  prefetchOnHover?: boolean;
  /** Automatically prefetch the route when the link enters the viewport (default: true) */
  prefetchOnVisible?: boolean;
  /** CSS class to apply when the current pathname matches `href` */
  activeClassName?: string;
  className?: string;
}

/**
 * Universal Next-Generation Link component.
 *
 * Features:
 * - Data-Saver-aware Speculation Rules prefetching.
 * - IntersectionObserver viewport prefetching.
 * - Pointer hover & touch intent prefetching.
 * - Route guards & permission checks before navigation.
 * - Automatic origin saving for auth flows (`saveOrigin={true}`).
 * - Form progress preservation (`preserveForm={true}`).
 * - Active state styling matching current route.
 *
 * @example
 * ```tsx
 * import { NavigoLink } from '@/lib/navigo';
 *
 * export function Header() {
 *   return (
 *     <nav>
 *       <NavigoLink href="/dashboard" activeClassName="text-purple-600 font-bold">
 *         Dashboard
 *       </NavigoLink>
 *       <NavigoLink href="/login" saveOrigin={true} className="btn-primary">
 *         Sign In
 *       </NavigoLink>
 *     </nav>
 *   );
 * }
 * ```
 */
export const NavigoLink = forwardRef<HTMLAnchorElement, NavigoLinkProps>(function NavigoLink(
  {
    href,
    replace = false,
    saveOrigin = false,
    preserveForm = false,
    restoreForm = false,
    fallback = '/',
    external = false,
    guard,
    prefetchOnHover = true,
    prefetchOnVisible = false,
    activeClassName = '',
    className = '',
    onClick,
    onMouseEnter,
    onTouchStart,
    target,
    download,
    rel,
    children,
    ...rest
  },
  forwardedRef
) {
  const pathname = usePathname();
  const { prefetch: navigoPrefetch } = useNavigo();
  const internalRef = useRef<HTMLAnchorElement | null>(null);
  const internalPathname = getInternalNavigoPathname(href);
  const isActive = Boolean(internalPathname && pathname && (pathname === internalPathname || (internalPathname !== '/' && pathname.startsWith(`${internalPathname}/`))));

  useEffect(() => {
    if (!prefetchOnVisible || !internalPathname || typeof IntersectionObserver === 'undefined') return;
    const el = internalRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          try {
            navigoPrefetch(href);
          } catch {
            // Prefetch is an optimization; a failed hint must not block navigation.
          }
          observer.disconnect();
        }
      },
      { rootMargin: '100px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [href, internalPathname, prefetchOnVisible, navigoPrefetch]);

  const handlePrefetch = () => {
    if (!prefetchOnHover || !getInternalNavigoPathname(href)) return;
    try {
      navigoPrefetch(href);
    } catch {
      // Prefetch is an optimization; a failed hint must not block navigation.
    }
  };

  const handleClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (e.defaultPrevented) return;

    if (isUnsafeNavigationScheme(href)) {
      e.preventDefault();
      return;
    }

    // Keep native download, named-window, fragment, modified-click and
    // non-HTTP actions intact. External HTTP(S) links require explicit opt-in.
    const navigableTarget = typeof window !== 'undefined'
      ? resolveNavigationTarget(href, window.location.origin)
      : null;
    const trimmedHref = href.trim().toLowerCase();
    const looksLikeHttpNavigation =
      trimmedHref.startsWith('http:') ||
      trimmedHref.startsWith('https:') ||
      trimmedHref.startsWith('/') ||
      trimmedHref.startsWith('\\\\') ||
      trimmedHref.startsWith('./') ||
      trimmedHref.startsWith('../');
    if (!navigableTarget && looksLikeHttpNavigation) {
      e.preventDefault();
      return;
    }
    if (navigableTarget?.external && !external) {
      e.preventDefault();
      return;
    }

    if (
      (download !== undefined && download !== false) ||
      (target !== undefined && target !== '' && target !== '_self') ||
      href.startsWith('#') ||
      !navigableTarget ||
      (navigableTarget.external && !external) ||
      e.button !== 0 ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.altKey
    ) return;

    e.preventDefault();

    await Navigo.to(href, {
      replace,
      saveOrigin,
      fallback: navigableTarget.external ? undefined : fallback,
      external,
      guard,
      preserveForm,
      restoreForm,
    });
  };

  const combinedClassName = `${className} ${isActive && activeClassName ? activeClassName : ''}`.trim();

  return (
    <a
      ref={(node) => {
        internalRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      }}
      href={href}
      target={target}
      download={download}
      rel={target === '_blank' ? Array.from(new Set([...(rel || '').split(/\s+/).filter(Boolean), 'noopener', 'noreferrer'])).join(' ') : rel}
      aria-current={isActive ? 'page' : rest['aria-current']}
      className={combinedClassName}
      onClick={handleClick}
      onMouseEnter={(e) => {
        handlePrefetch();
        if (onMouseEnter) onMouseEnter(e);
      }}
      onTouchStart={(e) => {
        handlePrefetch();
        if (onTouchStart) onTouchStart(e);
      }}
      {...rest}>
      {children}
    </a>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// <NavigoGuard> DECLARATIVE COMPONENT GUARD (With Auto-Unlock on Broadcast)
// ─────────────────────────────────────────────────────────────────────────────

export interface NavigoGuardProps {
  listenAuthBroadcast?: boolean;
  /** Guard condition: boolean or async evaluation function */
  isAllowed: boolean | (() => boolean | Promise<boolean>);
  /** Fallback route to redirect to if permission denied (default: '/login') */
  fallback?: string;
  /** Whether to automatically redirect to fallback when denied (default: true) */
  redirectToFallback?: boolean;
  /** React node to render while evaluating asynchronous guard condition */
  loadingFallback?: ReactNode;
  /** React node to render if access denied and not redirecting */
  deniedFallback?: ReactNode;
  /** Protected children elements rendered when access is granted */
  children: ReactNode;
}

/**
 * Client-side presentation guard. It improves navigation UX but is not an authorization boundary;
 * protected data and routes must enforce access on the server as well.
 * Evaluates authorization or conditions before rendering children.
 * If unauthorized, saves origin and automatically redirects to fallback.
 *
 * @example
 * ```tsx
 * import { NavigoGuard } from '@/lib/navigo';
 *
 * export default function AdminSettingsPage() {
 *   return (
 *     <NavigoGuard
 *       isAllowed={async () => checkAdminRole()}
 *       fallback="/dashboard"
 *       loadingFallback={<Spinner />}
 *     >
 *       <AdminSettingsPanel />
 *     </NavigoGuard>
 *   );
 * }
 * ```
 */
export function NavigoGuard({
  isAllowed,
  fallback = '/login',
  redirectToFallback = true,
  loadingFallback = null,
  deniedFallback = null,
  listenAuthBroadcast = true,
  children,
}: NavigoGuardProps) {
  const [status, setStatus] = useState<'checking' | 'allowed' | 'denied'>('checking');
  const checkGeneration = useRef(0);
  const mounted = useRef(false);
  const core = NavigoCore.getInstance();

  const check = useCallback(async () => {
    if (!mounted.current) return;
    const generation = ++checkGeneration.current;
    setStatus('checking');
    let allowed = false;
    try {
      allowed = typeof isAllowed === 'boolean' ? isAllowed : await isAllowed();
    } catch {
      // Authorization checks fail closed; an unavailable check never unlocks UI.
      allowed = false;
    }
    if (!mounted.current || generation !== checkGeneration.current) return;

    if (allowed) {
      setStatus('allowed');
      return;
    }

    setStatus('denied');
    if (redirectToFallback) {
      try {
        Navigo.saveOrigin();
        await Navigo.to(fallback, { replace: true });
      } catch {
        // Keep the denied fallback visible if navigation itself is unavailable.
      }
    }
  }, [core, fallback, isAllowed, redirectToFallback]);

  useEffect(() => {
    mounted.current = true;
    void check();
    return () => {
      mounted.current = false;
      checkGeneration.current += 1;
    };
  }, [check]);

  // Listen to cross-tab auth changes to auto-unlock without manual reload
  useEffect(() => {
    if (!listenAuthBroadcast) return;

    const unsubscribe = core.onBroadcast('AUTH_CHANGE', () => {
      void check();
    });

    return () => {
      unsubscribe();
    };
  }, [check, core, listenAuthBroadcast]);

  if (status === 'checking') return <>{loadingFallback}</>;
  if (status === 'denied') return <>{deniedFallback}</>;
  return <>{children}</>;
}
