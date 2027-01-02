# @ping-world/navigo

A framework-neutral navigation policy engine for browser applications, desktop webviews and server-side Fetch runtimes. Navigo provides safe same-origin URL handling, route policy, navigation lifecycle hooks, bounded history, explicit platform adapters and optional server response policies.

> **Development status:** private monorepo package under active hardening. Its engine and platform test suites are part of the repository validation pipeline, and Ping World's Next.js app now routes internal links through `NavigoLink` and programmatic push/replace/back through `useNavigoRouter`. Next.js remains the renderer and navigation adapter. The compatibility facade is retained for legacy behavior. The package is not published; browser E2E and clean external-consumer validation remain release gates.

## Design principles

- **No global singleton:** create one engine per application/router context. Server requests must use isolated instances.
- **No implicit navigation:** all navigation passes through an explicitly supplied adapter.
- **Universal HTTP(S) destinations:** same-origin routes use the host SPA router; external HTTP(S) URLs are rejected by default and require `{ external: true }`; opted-in destinations run global Navigo hooks and are dispatched as full-document navigation. Credentials, dangerous protocols, encoded path separators and malformed inputs are rejected.
- **Fail closed:** route guards and before-navigation hooks must explicitly allow a destination or return a validated same-origin redirect.
- **Bounded work:** URL length, query count/value sizes, redirect depth, history entries, guard duration and adapter duration have limits.
- **Lifecycle-safe:** hooks, adapter subscriptions, abort signals and listeners have cleanup paths.
- **Local privacy:** form data is not captured. Browser persistence uses tab-scoped session storage with bounded in-memory fallback; no cookies or `window.name` fallback.
- **Security honesty:** client route guards are UX controls, not authentication or authorization boundaries.

## Installation

The package remains private inside the monorepo while its API and release licence are reviewed. After release, the intended installation will be:

```bash
npm install @ping-world/navigo
```

## Quick start

```ts
import {
  NavigationEngine,
  createHistoryAdapter,
  createBrowserStoragePort,
} from "@ping-world/navigo";

const engine = new NavigationEngine({
  origin: window.location.origin,
  basePath: "/console", // optional application mount path
  adapter: createHistoryAdapter(),
  storage: createBrowserStoragePort(),
  defaultRoute: "/",
});

engine.registerRule({
  pattern: "/account/:accountId",
  guard: async ({ params, signal }) => {
    if (signal.aborted) return false;
    return await canOpenAccount(params?.accountId ?? "");
  },
  fallback: "/sign-in",
});

const result = await engine.navigate("/account/123");
if (!result.ok) {
  // result.reason is one of invalid-target, blocked, cancelled,
  // redirect-loop, timeout, adapter-unavailable or adapter-error.
  console.warn("Navigation did not complete:", result.reason);
}

// Release subscriptions and pending work when the owning router is disposed.
engine.dispose();
```

## Package entry points

| Import | Purpose |
| --- | --- |
| `@ping-world/navigo` | Engine, contracts, URL helpers, storage, browser adapters and Fetch server helpers |
| `@ping-world/navigo/browser` | Browser History API, full-document navigation and tab-scoped storage adapters |
| `@ping-world/navigo/adapters` | Framework-neutral router callback adapter for custom SPA and native navigation systems |
| `@ping-world/navigo/server` | Standard Web Fetch security helpers and response-header integration |
| `@ping-world/navigo/url` | URL validation, query serialization and route matching |
| `@ping-world/navigo/storage` | Bounded memory and tab-scoped storage ports |

The root entry has no React, Next.js, React Native, Tauri or Node-specific runtime dependency. React/Next integrations are kept separate from the core package.

## Engine API

- `new NavigationEngine(options)`: create an isolated engine. Requires an absolute HTTP(S) origin.
- `resolve(target)`: validate and normalize a same-origin route.
- `resolveTarget(target)`: classify a safe internal route or external HTTP(S) destination.
- `navigate(target, options?)`: evaluate global hooks, internal route guards, follow bounded internal redirects and call the platform adapter. External destinations always use hard navigation.
- `forward()`: move through guarded in-app forward history.
- `refresh()`: request a soft route refresh through the active router adapter.
- `hardRefresh()`: request a full-document refresh through the active adapter for service-worker/deployment updates.
- `prefetch(target)`: request same-origin route prefetch through the active adapter.
- `pushState(state)` / `replaceState(state)`: manage bounded, same-document transient state through the adapter.
- `historyBack()` / `historyForward()`: consume transient state entries through native host history actions; these are distinct from guarded route `back()` / `forward()`.
- `registerRule(rule)` / `registerRules(rules)`: add route policies.
- `unregisterRule(pattern)` / `clearRules()`: remove route policies.
- `beforeEach(hook)` / `afterEach(hook)`: register lifecycle hooks; both return idempotent unsubscribe functions.
- `back(fallback?)`: return to the previous successful in-app destination, or use a safe fallback.
- `getHistory()` / `getSnapshot()`: obtain defensive, read-only navigation state.
- `subscribe(listener)`: observe successful and adapter-originated location changes.
- `setAdapter(adapter)`: replace the platform router without discarding route policies.
- `clearHistory()`: clear the internal history snapshot.
- `dispose()`: abort pending work and release subscriptions, hooks and listeners.

### Engine options

- `origin` — required canonical HTTP(S) origin without credentials, path, query or fragment.
- `basePath` — optional mount path such as `/console`; it is applied once and stripped for route matching.
- `defaultRoute` — safe same-origin fallback path.
- `adapter` — explicit `getCurrentUrl()` and `navigate()` implementation, with optional `subscribe()`, `refresh()`, `hardRefresh()`, `prefetch()`, `pushState()`, `replaceState()`, `back()`, `forward()` and `dispose()`.
- `external` — explicit per-navigation opt-in for an external HTTP(S) destination; defaults to `false`. Scoped same-origin navigation is always the default.
- `storage` / `storagePrefix` — optional storage port and isolated key prefix.
- `maxHistoryEntries` — bounded history, default 50 and maximum 500.
- `maxUrlLength` — maximum URL length, default 8192.
- `maxRedirects` — maximum redirect depth, default 8.
- `guardTimeoutMs` — maximum duration for each guard/hook, default 10 seconds.
- `navigationTimeoutMs` — maximum adapter commit duration, default 30 seconds.

A route guard receives `to`, `from`, optional decoded route `params`, optional metadata and an `AbortSignal`. Return `true` to allow, `false` to deny, or a same-origin path to redirect. Undefined and other unexpected values are denied. Guard errors and timeouts fail closed.

## Browser adapters

- `createHistoryAdapter(window?)` uses `history.pushState/replaceState`, emits `navigo:navigate`, and subscribes to programmatic changes plus browser `popstate`.
- `createLocationAdapter(window?)` performs full-document navigation for safe internal destinations and explicitly opted-in external HTTP(S) destinations in simple/static applications.
- `createRouterAdapter(routerPort, { origin })` adapts explicit `getCurrentUrl`, `push`, `replace`, `hardNavigate`, optional `refresh`, `prefetch` and `subscribe` callbacks without importing a router framework. External HTTP(S) destinations are never sent to SPA push/replace methods.
- `createBrowserStoragePort()` uses tab-scoped `sessionStorage` when available and falls back to bounded memory storage.

The browser adapters require a real or explicitly supplied Window when constructed. Importing the package during SSR is safe; browser globals are not read at module initialization. A host SPA may listen for `navigo:navigate` or provide its own adapter.

## Universal router adapters

Navigo is the policy and orchestration layer. A host router is an execution adapter: it renders routes and performs the framework-specific action only after Navigo has validated the destination and evaluated the applicable hooks.

```ts
import { NavigationEngine, createRouterAdapter, createBrowserStoragePort } from "@ping-world/navigo";

const adapter = createRouterAdapter({
  getCurrentUrl: () => window.location.pathname + window.location.search + window.location.hash,
  push: (url, options) => router.push(url, { scroll: options.scroll !== false }),
  replace: (url, options) => router.replace(url, { scroll: options.scroll !== false }),
  hardNavigate: (url, options) => {
    if (options.replace) window.location.replace(url);
    else window.location.assign(url);
  },
  refresh: () => router.refresh(),
  hardRefresh: () => window.location.reload(),
  prefetch: (url) => router.prefetch(url),
  back: () => router.back(),
  forward: () => router.forward(),
  pushState: (url, state) => window.history.pushState({ __navigo: state }, "", url),
  replaceState: (url, state) => window.history.replaceState({ __navigo: state }, "", url),
  subscribe: (listener) => subscribeToHostRouteChanges(listener),
  dispose: () => releaseHostRouterResources(),
}, { origin: window.location.origin });

const navigo = new NavigationEngine({
  origin: window.location.origin,
  adapter,
  storage: createBrowserStoragePort(),
});

await navigo.navigate("/account"); // mapped to router.push
await navigo.navigate("/account", { replace: true }); // mapped to router.replace
await navigo.navigate("https://docs.example.org/guide", { external: true }); // opt in; hardNavigate, never router.push
await navigo.back(); // guarded in-app back
await navigo.forward(); // guarded in-app forward
await navigo.refresh(); // mapped to router.refresh
navigo.prefetch("/reports"); // mapped to router.prefetch
await navigo.pushState({ activeDialog: "file-viewer" }); // transient same-route entry
await navigo.historyBack(); // consume that transient entry
```

Pass an explicit `origin` when `getCurrentUrl()` returns a relative pathname. Adapter subscriptions are cleaned up on replacement/disposal, then the optional `dispose()` callback releases any remaining host resources. The adapter does not import Next.js, React Router, Vue Router or any framework. Map the host router's push/replace/refresh/prefetch functions to the callbacks shown above. Provide `hardNavigate` for external HTTP(S) links and explicit full-document navigation.

For Ping World's Next.js app, `useNavigoRouter()` maps `push`, `replace`, guarded `back`/`forward`, `refresh` and `prefetch` through Navigo. `Navigo.pushState`, `replaceState`, `historyBack` and `historyForward` manage transient same-route overlays and assessment markers through the adapter. `NavigoProvider` accepts an optional custom adapter; when supplied, it does not install the Next route observer. Same-tab external HTTP(S) links rendered with `NavigoLink external` also pass through Navigo; without `external`, they are blocked by the component. Downloads, modified clicks, explicit new-tab/window targets and browser-native actions such as `mailto:` and `tel:` retain native browser behavior.

External destinations run global guards and lifecycle hooks, but internal path rules are not applied to another origin. Client-side policies are not security boundaries; the destination server remains responsible for its own authorization.

## Server helpers

The `/server` entry uses standard `Request`, `Response` and `Headers` APIs:

- `classifyUserAgent()` provides advisory classification only. User-Agent strings are spoofable and are never treated as verified crawler identity.
- `getWebSecurityHeaders()` returns conservative headers and optional segment-aware noindex policy. HSTS is opt-in.
- `applyWebSecurityHeaders()` merges those headers without replacing the host response body/status or existing policy headers.
- `createWebSecurityHandler()` optionally applies a host-supplied authorization callback.
- `withNavigoServer()` wraps a Fetch handler with those optional policies.

Do not use User-Agent detection as an authentication or authorization mechanism. The host application remains responsible for authentication, authorization, CSRF protection, rate limiting, data access and API security. Avoid enabling HSTS until every relevant host is HTTPS-only.

## Testing and package verification

From the repository root:

```bash
npm run test:navigo
npm run typecheck
npm run build
```

The package test command builds declarations/ESM, runs URL, storage, engine, browser and server regression tests, then previews the npm tarball contents. The root `npm test` includes the Navigo package suite.

## Ping World integration status

The existing `src/lib/navigo` implementation is retained as a compatibility layer while the new engine is validated. The root TypeScript aliases expose `@ping-world/navigo` for controlled integration, but existing production call sites have not been wholesale redirected to the new package.

Migration will happen incrementally after:
1. Package build and test matrix passes.
2. Legacy API compatibility mapping is complete.
3. Web, desktop and mobile adapters are tested in their real runtimes.
4. Server proxy behavior is reviewed separately from client navigation.
5. Existing authentication, origin-resume, form-preservation and broadcast behaviors have explicit replacements or remain in the compatibility layer.

## Release status

Not published. `package.json` intentionally remains `private` with `UNLICENSED` metadata until the owner confirms the distribution licence and npm-scope release decision. No npm publish has been performed.
