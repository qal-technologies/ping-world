# Navigo - Universal Zero-Dependency Navigation & Route Security Engine

> **Universal Developer Guide & Technical Reference**  
> Location: `src/lib/navigo/GUIDE.md`  
> Author: Navigo Core Team (Created by PingWorld Engineering)  
> Version: 2.1.0  
> License: MIT / Universal Open-Source Specification

---

## 1. Executive Summary & Design Philosophy

`Navigo` is an ultra-fast, zero-dependency universal navigation, routing security, form progress preservation, and bot defense engine. It is designed to be completely standalone and framework-agnostic—equally capable in Next.js, React SPA, Vite, Remix, Vue, Node.js, Express, and Cloudflare Workers/Edge runtimes.

### Core Architectural Pillars
1. **Zero External Package Dependencies**: Implemented strictly with standard Web APIs and ECMAScript primitives.
2. **Framework & Host Agnostic**: Navigo is decoupled from any specific host project. All paths, keys, and behaviors are configurable via generic parameters (`/app`, `/dashboard`, `/account`, `/checkout`, `/login`).
3. **Conditional, Leak-Free Storage Hierarchy**: Writes only to the single active working storage tier. Never duplicates writes across storage engines to prevent memory leaks or storage exhaustion.
4. **Resilient Across Hard Navigations**: When storage APIs are blocked in strict private browsing, Navigo leverages `document.cookie` and `window.name` so state survives page reloads and cross-origin authentication hops without disappearing like naive memory maps.
5. **Smart Origin Tracking & Auto-Resume**: Remembers where the user was before signing in and resumes navigation seamlessly.
6. **Form Progress Preservation & Recovery (Opt-in)**: Captures user input progress on multi-step forms and automatically restores values on return. Confirmed restorations are immediately cleared from storage to prevent memory accumulation.
7. **Performance-Guarded Prefetching**: Data-Saver-aware and slow-connection-aware (2G). Never lags user devices or wastes cellular bandwidth. Capped with a bounded LRU eviction queue.
8. **Multi-Platform Server Suite**: Pre-built adaptors for Next.js Middleware, Express, and standard Web Fetch runtimes (Cloudflare Workers, Deno, Bun).
9. **Timing-Safe Route Locks & Anti-Bypass Bot Defense**: Constant-time passkey verification (preventing timing attacks) paired with header anomaly heuristics to catch scrapers attempting user-agent spoofing.

---

## 2. Directory Architecture

```
src/lib/navigo/
├── types.ts      # TypeScript interfaces, configuration types, and guard contracts
├── core.ts       # Client-side core engine (SafeStorage, prefetching, cross-tab sync, form state)
├── server.ts     # Multi-platform server engine (bot detection, timing-safe locks, dynamic discovery)
├── router.ts     # High-level Navigo facade API
├── react.tsx     # React & Next.js bindings (useNavigo, useFormPreservation, NavigoLink, NavigoGuard)
├── index.ts      # Public module exports
└── GUIDE.md      # This comprehensive developer reference
```

---

## 3. Global Configuration & Runtime Initialization

Initialize or configure Navigo anywhere in your application (typically in a root layout, `_app.tsx`, or entry file):

```ts
import { Navigo } from '@/lib/navigo';

Navigo.configure({
  defaultLoginRoute: '/login',
  defaultRegisterRoute: '/register',
  defaultHomeRoute: '/dashboard',
  authRoutes: ['/login', '/register', '/forgot-password', '/reset-password'],

  // Opt-in: Last Location Tracking
  rememberLastLocation: true,

  // Opt-in: Form Input Progress Preservation
  preserveFormInputs: true,

  // Network Performance Protections
  prefetchDataSaverAware: true,
  prefetchMaxEntries: 50,

  // Cross-Tab Sync
  enableCrossTabSync: true,
});
```

### Complete Configuration Options (`NavigoConfig`)

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `defaultLoginRoute` | `string` | `'/login'` | Destination when authentication is required. |
| `defaultRegisterRoute` | `string` | `'/register'` | Destination for user registration. |
| `defaultHomeRoute` | `string` | `'/'` | Default fallback when no return origin exists. |
| `authRoutes` | `string[]` | `['/login', '/register', ...]` | Routes never recorded as return origins to prevent auth loops. |
| `rememberLastLocation`| `boolean` | `false` | When true, automatically records last visited URL across sessions. |
| `preserveFormInputs` | `boolean` | `false` | When true, enables safe input progress caching for tagged fields. |
| `prefetchDataSaverAware`| `boolean`| `true` | Disables all prefetching when Data-Saver or slow 2G connection is active. |
| `prefetchMaxEntries` | `number` | `50` | Maximum entries retained in prefetch queue (prevents memory leaks). |
| `enableCrossTabSync` | `boolean` | `true` | Synchronizes redirect events across all open browser tabs. |
| `storagePrefix` | `string` | `'navigo_'` | Key prefix for storage items. |

---

## 4. Conditional Storage Engine & Reload Persistence

### The Problem with Naive In-Memory Maps
Many client routers attempt to use an in-memory `Map` when browser storage is blocked. However, **as soon as a full page reload or traditional navigation occurs, JavaScript heap memory is completely wiped**, losing the user's return origin and form state.

### How Navigo Solves This: 5-Tier Conditional Hierarchy

```mermaid
flowchart TD
    Start["SafeStorage.setItem(key, value)"] --> T1{"Tier 1: sessionStorage writable?"}
    T1 -- Yes --> S1["Write to sessionStorage ONLY"]
    T1 -- Quota/Security Error --> T2{"Tier 2: localStorage writable?"}
    T2 -- Yes --> S2["Write to localStorage ONLY"]
    T2 -- Error --> T3{"Tier 3: document.cookie available?"}
    T3 -- Yes --> S3["Write to Session Cookie (survives reload)"]
    T3 -- Disabled --> T4{"Tier 4: window.name accessible?"}
    T4 -- Yes --> S4["Write to window.name JSON store (survives reload)"]
    T4 -- No --> S5["Tier 5: Fallback to Memory Map"]
```

1. **Conditional Single-Tier Execution**: Navigo detects the working tier and writes **ONLY** to that tier. It never performs redundant duplicate writes across stores.
2. **Reload Persistence in Private Browsing**: If web storage is disabled, `document.cookie` (with `SameSite=Lax; max-age=86400`) or `window.name` retain the state across hard navigations and OAuth redirects without touching restricted storage.
3. **Zero Storage Pollution**: Calling `clearOrigin()` or `clearFormState()` removes the entry cleanly with no residual memory leaks.

---

## 5. Performance-Guarded Prefetching (0ms Instant Loads)

Navigo ensures prefetching **never degrades browser performance or consumes excessive mobile data**:

```mermaid
flowchart LR
    A["Navigo.prefetch('/checkout')"] --> B{"Data Saver active or 2G network?"}
    B -- Yes --> C["Skip prefetch entirely (Preserve data)"]
    B -- No --> D{"Queue >= 50 entries?"}
    D -- Yes --> E["Evict oldest entry (LRU)"]
    D -- No --> F{"Speculation Rules supported?"}
    F -- Yes --> G["Inject Speculation Rules script ONLY"]
    F -- No --> H{"link rel='prefetch' supported?"}
    H -- Yes --> I["Inject link rel='prefetch' ONLY"]
    H -- No --> J["requestIdleCallback low-priority fetch"]
```

### Programmatic Usage:
```ts
import { Navigo } from '@/lib/navigo';

// Automatically respects Data Saver and limits memory to 50 URLs
Navigo.prefetch('/account/billing', 'moderate');
```

---

## 6. Form Input Progress Preservation & Recovery

Long multi-step forms or checkout flows often cause user frustration if the user accidentally navigates away or is redirected to login. Navigo provides a robust, security-first form state restoration system.

### How it Works:
1. **Security-First Exclusion**: Sensitive inputs (`password`, `credit card`, `cvv`, `token`, `ssn`) and any elements with `data-navigo-ignore` are **strictly barred** from being captured.
2. **Identification**: Fields must have an `id`, `name`, or `data-navigo-id`.
3. **Automatic Event Dispatch**: Restored values trigger synthetic `input` and `change` DOM events, ensuring React, Vue, and Angular controlled state hooks synchronize immediately.
4. **Auto-Clear Confirmation**: Once restoration is confirmed, the state is **immediately purged from storage** to avoid memory buildup and state contamination.

### React Hook Example (`useFormPreservation`):
```tsx
import { useFormPreservation } from '@/lib/navigo';

export function OnboardingForm() {
  const { save, restore } = useFormPreservation({
    selector: '#onboarding-form',
    autoRestore: true,        // Automatically restores saved inputs on mount
    autoSaveOnUnmount: true,  // Automatically saves progress before navigating away
  });

  return (
    <form id="onboarding-form">
      <div>
        <label htmlFor="companyName">Company Name</label>
        <input id="companyName" name="companyName" placeholder="Acme Inc." />
      </div>

      <div>
        <label htmlFor="role">Role</label>
        <select id="role" name="role">
          <option value="developer">Developer</option>
          <option value="designer">Designer</option>
        </select>
      </div>

      {/* Sensitive fields are automatically skipped by Navigo */}
      <input type="password" id="password" />

      <button type="button" onClick={() => save()}>Save Progress</button>
    </form>
  );
}
```

### Vanilla / Programmatic Example:
```ts
import { Navigo } from '@/lib/navigo';

// Save form state before opening modal or redirecting
Navigo.saveFormState('#checkout-form');

// Restore form state after returning
Navigo.restoreFormState('#checkout-form');
```

---

## 7. Last Visited Location Tracking

To automatically return returning users to where they left off:

### 1. Enable on Application Root
```tsx
// In Root Layout or App Component:
import { useEffect } from 'react';
import { Navigo } from '@/lib/navigo';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Enabled only when rememberLastLocation: true in Navigo.configure
    Navigo.trackLastLocation();
  }, []);

  return <div>{children}</div>;
}
```

### 2. Resume on Authentication or Return
```ts
import { Navigo } from '@/lib/navigo';

// Navigates to last visited URL, or falls back to /dashboard
await Navigo.resumeLastLocation('/dashboard');
```

---

## 8. Smart Origin Tracking & Resume Flow

```mermaid
sequenceDiagram
    participant User
    participant App as Application Page (/settings/billing)
    participant Navigo
    participant Login as Login Screen (/login)

    User->>App: Clicks "Sign In"
    App->>Navigo: Navigo.saveOrigin()
    Navigo->>Navigo: Stores "/settings/billing" in SafeStorage
    App->>Login: Navigates to /login
    User->>Login: Completes login credentials
    Login->>Navigo: Navigo.resume('/dashboard')
    Navigo->>App: Redirects back to "/settings/billing" & clears stored origin
```

---

## 9. Bulk & Wildcard Route Security Guards

Navigo allows protecting multiple paths at once using string arrays and wildcards:

```ts
import { Navigo } from '@/lib/navigo';

// Bulk secure multiple routes at once
Navigo.secureMany(
  ['/dashboard/*', '/account/*', '/billing/*'],
  async () => {
    const session = await checkUserSession();
    return Boolean(session);
  },
  '/login',
  (deniedTo, from) => {
    console.warn(`Access denied to ${deniedTo} from ${from}`);
  }
);
```

### Declarative React Guard (`<NavigoGuard>`):
```tsx
import { NavigoGuard } from '@/lib/navigo';

export default function AnalyticsPage() {
  return (
    <NavigoGuard
      isAllowed={userHasSubscription}
      fallback="/pricing"
      loadingFallback={<Spinner />}
      deniedFallback={<div>Subscription required. Redirecting...</div>}
    >
      <PremiumAnalyticsDashboard />
    </NavigoGuard>
  );
}
```

---

## 10. Multi-Platform Server Engine & Next.js Middleware

`NavigoServer` provides universal middleware capabilities across Next.js, Express, and standard Web Fetch runtimes.

### Next.js 16+ Proxy Handler (`src/proxy.ts`):
```ts
import { NavigoServer } from '@/lib/navigo/server';

export const proxy = NavigoServer.createProxy({
  // 1. Block automated vulnerability scanners & scrapers
  blockScrapers: true,

  // 2. Hide private paths from search crawlers
  noIndexPaths: ['/settings', '/admin', '/api/private'],

  // 3. Inject enterprise security headers
  securityHeaders: true,

  // 4. Dynamic discovery generation (serves /robots.txt, /llms.txt, /.well-known/a-catalog.json)
  serveDiscovery: true,
  discoveryOptions: {
    siteDomain: 'https://example.com',
    appName: 'Acme Platform',
    appDescription: 'High-performance cloud tools platform.',
  },

  // 5. Route locks with timing-safe passkeys
  lockedPaths: {
    '/secret-portal': {
      mode: 'ghost', // Stealth 404 decoy
      passKey: ['primary-secret-key', 'backup-rotation-key'],
    },
  },
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/).*)'],
};

export default proxy;
```

### Express / Connect Middleware:
```ts
import express from 'express';
import { NavigoServer } from './lib/navigo/server';

const app = express();

app.use(NavigoServer.createExpressMiddleware({
  blockScrapers: true,
  securityHeaders: true,
}));
```

### Cloudflare Workers / Deno / Bun Web Handler:
```ts
import { NavigoServer } from './lib/navigo/server';

const handler = NavigoServer.createWebHandler({
  blockScrapers: true,
});

export default {
  async fetch(request: Request) {
    const blockedResponse = await handler(request);
    if (blockedResponse) return blockedResponse;
    return fetch(request);
  },
};
```

---

## 11. Timing-Safe Passkey Verification Explained

### Why Traditional String Comparison Fails
A standard comparison like `headerKey === secretKey` terminates on the first mismatched byte. An attacker measuring request response latency with high precision can determine how many characters of their guess were correct, allowing them to brute-force secrets in polynomial time instead of exponential time.

### Navigo's Constant-Time Protection
Navigo compares every byte using bitwise XOR operations (`result |= a.charCodeAt(i) ^ b.charCodeAt(i)`). The comparison takes the exact same number of CPU cycles regardless of whether the first character or last character mismatched, completely neutralizing timing attack vectors.

---

## 12. Anti-Bypass Bot Detection & Header Discrepancy Heuristics

Scrapers often attempt to bypass naive User-Agent checks. Navigo employs multi-layered heuristics:

1. **Empty/Missing UA Detection**: Automated tools that omit User-Agent headers or supply whitespace are immediately assigned an anomaly score of `100` and blocked.
2. **Vulnerability Scanners**: Signatures for `sqlmap`, `nikto`, `masscan`, `nmap`, `gobuster`, `dirbuster`, `wpscan`, `nuclei`, `burpsuite`, `ffuf`, etc. are blocked outright.
3. **Header Discrepancy Analysis**: If a User-Agent claims to be desktop Chrome or Safari but lacks standard browser headers (`Accept-Language` or sends curl-like `Accept: */*`), Navigo flags the anomaly and denies access.

---

## 13. Dynamic Discovery Routes (`robots.txt`, `llms.txt`, `a-catalog.json`)

To isolate Navigo and prevent requiring manual disk files, `NavigoServer` can generate and serve standards dynamically:

- **Robots Directives**: `NavigoServer.generateRobotsTxt(options)`
- **LLM Context Markdown**: `NavigoServer.generateLlmsTxt(options)`
- **WebMCP / Agent Catalog**: `NavigoServer.generateAgentCatalog(options)`

When `serveDiscovery: true` is configured in `NavigoServer.createMiddleware`, requests to `/robots.txt`, `/llms.txt`, and `/.well-known/a-catalog.json` are intercepted and returned dynamically with proper caching headers (`s-maxage=86400`).

---

## 14. Multi-Purpose Cross-Tab & Local Broadcast Engine

Navigo features an origin-scoped, echo-safe broadcast engine. It supports:
1. **Universal Navigation Commands** (e.g. redirecting all tabs on global sign-out).
2. **Authentication State Broadcasting** (`AUTH_CHANGE`): Automatically unlocks gated pages across all open tabs when a user signs in without requiring page reloads.
3. **Keyed State Synchronization**: Share updates across tabs and local components (e.g. profile display name updates, theme changes) scoped strictly to the current origin.
4. **Leak-Free Subscriptions**: The `useNavigoBroadcast()` React hook automatically unsubscribes on unmount.

### Emitting Broadcasts:
```ts
import { Navigo } from '@/lib/navigo';

// 1. Redirect all other open tabs
Navigo.broadcast('/login');

// 2. Broadcast authentication change
Navigo.broadcastAuth('logged_in');

// 3. Broadcast keyed state update
Navigo.broadcast('STATE_UPDATE', { displayName: 'Alex' }, { key: 'displayName', fromRoute: '/settings' });
```

### Listening with React Hook (`useNavigoBroadcast`):
```tsx
import { useNavigoBroadcast } from '@/lib/navigo';

export function DashboardHeader() {
  const { data } = useNavigoBroadcast('AUTH_CHANGE', (msg) => {
    if (msg.key === 'logged_in') {
      revalidateSession();
    }
  });

  return <div>Welcome back!</div>;
}
```

---

## 15. Complete API Reference

| Facade Method | Parameters | Return | Description |
| :--- | :--- | :--- | :--- |
| `Navigo.configure(config)` | `Partial<NavigoConfig>` | `void` | Updates global Navigo settings at runtime. |
| `Navigo.setAdapter(adapter)` | `NavigoRouterAdapter \| null` | `void` | Registers client router adapter (Next.js useRouter, React Router). |
| `Navigo.to(target, options?)` | `NavigationTarget, NavigationOptions?` | `Promise<boolean>` | Universal client navigation with guard checks and parameter parsing. |
| `Navigo.replace(target, options?)` | `NavigationTarget, NavigationOptions?` | `Promise<boolean>` | Replaces current history entry. |
| `Navigo.back(fallback?)` | `string?` | `Promise<void>` | Safe back-navigation within internal app stack or fallback. |
| `Navigo.canGoBack()` | None | `boolean` | Returns `true` if previous internal pages exist in the session. |
| `Navigo.saveOrigin(custom?)` | `string?` | `void` | Saves current (or custom) URL to safe storage. |
| `Navigo.getOrigin(fallback?)` | `string?` | `string` | Multi-stage origin discovery (storage -> query -> referrer -> fallback). |
| `Navigo.resume(fallback?, opts?)` | `string?, NavigationOptions?` | `Promise<void>` | Consumes origin and navigates back to it. |
| `Navigo.saveFormState(target?)` | `string \| HTMLElement?` | `boolean` | Captures form input progress (excluding passwords & secrets). |
| `Navigo.restoreFormState(target?)` | `string \| HTMLElement?` | `boolean` | Restores form input progress and purges storage once confirmed. |
| `Navigo.clearFormState(route?)` | `string?` | `void` | Purges preserved form state for route. |
| `Navigo.trackLastLocation()` | None | `void` | Records current location to storage if enabled. |
| `Navigo.getLastLocation(fallback?)`| `string?` | `string` | Retrieves last remembered location. |
| `Navigo.resumeLastLocation(fallback?, opts?)` | `string?, NavigationOptions?` | `Promise<boolean>` | Navigates user back to their last visited location. |
| `Navigo.secure(pattern, guard, fallback?, onDenied?)` | `string \| string[], ...` | `void` | Registers pattern-based security rules. |
| `Navigo.secureMany(patterns, guard, fallback?, onDenied?)` | `string[], ...` | `void` | Bulk registers security rules. |
| `Navigo.prefetch(url, eagerness?)` | `string, eagerness?` | `void` | Data-Saver-aware speculative prefetching. |
| `Navigo.broadcast(actionOrPayload, data?, opts?)` | `string \| BroadcastPayload, ...` | `void` | Multi-purpose cross-tab & local broadcast dispatcher. |
| `Navigo.onBroadcast(filter, callback)` | `string \| BroadcastFilter, ...` | `() => void` | Subscribes to broadcasts matching action, key, or route. |
| `Navigo.broadcastAuth(state)` | `'logged_in' \| 'logged_out'` | `void` | Broadcasts only a state hint; receiving tabs refresh their own server-backed session. |
| `Navigo.cleanupStaleData()` | None | `void` | Purges temporary items and form states older than 24h. |
| `Navigo.match(pattern, path)` | `string, string` | `{ matches, params }` | Path pattern matcher with named parameters. |
| `Navigo.buildQuery(params)` | `QueryParams` | `string` | Serializes params into clean query strings. |
| `Navigo.breadcrumbs(path, labels?)` | `string, Record<string, string>?` | `NavigoBreadcrumb[]` | Generates hierarchical breadcrumbs. |
| `Navigo.beforeEach(hook)` | `NavigationHook` | `() => void` | Global pre-navigation hook. |
| `Navigo.afterEach(hook)` | `NavigationHook` | `() => void` | Global post-navigation hook. |
