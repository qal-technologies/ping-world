# Navigo — application integration guide

Navigo is being extracted into the framework-independent package at `packages/navigo`. The package is the source of truth for URL validation, route matching, navigation lifecycle, adapters, storage ports and Web-standard server security. The older `src/lib/navigo` facade remains as a compatibility layer while Ping World call sites migrate.

## Package layout

| Module | Responsibility |
| --- | --- |
| `packages/navigo/src/engine.ts` | Navigation lifecycle, route guards, hooks, history, cancellation and adapter coordination |
| `packages/navigo/src/url.ts` | Same-origin URL normalization, route matching and query serialization |
| `packages/navigo/src/storage.ts` | Bounded memory storage and session-storage ports |
| `packages/navigo/src/browser.ts` | Browser History API, full-document navigation and browser storage adapters |
| `packages/navigo/src/server.ts` | Web Fetch security headers, authorization middleware and path-prefix policies |
| `packages/navigo/src/types.ts` | Public contracts |
| `src/lib/navigo/nextAdapter.ts` | Next.js App Router adapter that waits for the observed route transition |
| `src/lib/navigo/react.tsx` | React hooks, links, guards and provider |
| `src/lib/navigo/router.ts` | Compatibility facade for existing `Navigo.*` calls |
| `src/proxy.ts` | Next.js 16 Proxy integration using the package's Web-standard server primitives |

The old duplicated Next-specific server implementation was removed. Server middleware should use `@ping-world/navigo/server`, not a second framework-specific copy.

## Using the core engine

The engine is adapter-driven. It does not import Next.js, React, the DOM or a particular router package.

```ts
import { NavigationEngine } from "@ping-world/navigo/engine";
import { createHistoryAdapter, createBrowserStoragePort } from "@ping-world/navigo/browser";

const adapter = createHistoryAdapter();
const engine = new NavigationEngine({
  origin: window.location.origin,
  defaultRoute: window.location.pathname,
  adapter,
  storage: createBrowserStoragePort(),
  basePath: "/",
});

const result = await engine.navigate("/reports", {
  replace: false,
  scroll: true,
});

if (!result.ok) {
  // Inspect result.reason: blocked, timeout, cancelled,
  // adapter-unavailable, adapter-error or redirect-loop.
}

engine.dispose();
```

Use `NavigationEngine.create` only through the class constructor; create one engine per router/application instance. Dispose it when its host adapter is no longer active. The compatibility `Navigo` facade uses a provider-managed engine stack so nested providers can be removed without clearing a newer provider.

## Next.js integration

Wrap the application in `NavigoProvider` once near the root:

```tsx
import { NavigoProvider } from "@/lib/navigo/react";

export function Providers({ children }: { children: React.ReactNode }) {
  return <NavigoProvider>{children}</NavigoProvider>;
}
```

Existing code can continue using `Navigo.to`, `Navigo.replace`, `Navigo.back`, `Navigo.secure`, `Navigo.beforeEach` and `Navigo.afterEach`. Once the provider installs the new engine, these calls use the package engine and the Next adapter. Before the provider is mounted, the compatibility facade retains its legacy fallback behaviour.

The Next adapter waits for the pathname/search/hash to reflect the requested transition. It handles cancellation, adapter timeouts and cleanup. Next router state is not treated as committed merely because `router.push()` returned.

## URL and route rules

- Only HTTP(S) same-origin destinations are accepted.
- Protocol-relative, external-origin, credential-bearing and unsafe-protocol URLs are rejected.
- Backslashes, control characters, malformed percent encoding, encoded separators and dot-segment traversal are rejected.
- Query serialization is bounded; arrays are appended in a predictable order and unsupported values fail validation.
- Route patterns support literal segments, `:parameter`, `*` for one segment and terminal `**` for the remaining path.
- Duplicate/unsafe parameter names, non-terminal catch-all wildcards and malformed patterns are rejected.
- A configured `basePath` must be an absolute, safe pathname. It cannot be a protocol-relative URL or contain encoded separators or dot segments.

## Navigation lifecycle and failure handling

The engine provides:

- Asynchronous route guards and before hooks with bounded execution time.
- Explicit guard outcomes: return `true` to allow, `false` to block, or a same-origin path to redirect.
- Latest-request cancellation while policy checks are running.
- Bounded redirect chains to prevent loops.
- Adapter commit timeouts and cancellation races, so a hung adapter cannot block the commit queue indefinitely.
- Bounded history and external browser back/forward reconciliation.
- After hooks treated as observers; they cannot roll back a committed navigation or hold up its result.
- Idempotent disposal and best-effort adapter cleanup.
- An explicit result object so blocked, cancelled, timed-out and adapter-failed transitions are distinguishable.

A custom adapter must implement `getCurrentUrl()` and `navigate()`. It should honor the supplied `AbortSignal`, resolve only when its host transition is committed, and release its own listeners/resources. Adapter timeouts protect the engine from a non-cooperative adapter, but cannot undo side effects from an adapter that ignores cancellation after changing the host URL.

## Storage and form privacy

The package storage port is intentionally small and bounded. Browser storage uses `sessionStorage` with an in-memory fallback. It does not silently fall back to `localStorage`, cookies or `window.name`.

The compatibility form-preservation helper is a convenience for non-sensitive drafts only. It excludes password, file, hidden, payment and one-time-code fields, supports explicit opt-out attributes (`data-navigo-ignore`, `data-private`, `data-sensitive`), validates stored shape and age, and caps payload size. Never use it for credentials, tokens, payment details, medical information or other sensitive records. Use an application-owned, consent-aware persistence layer when data must survive beyond a tab session.

## Server security

Use the Web-standard primitives from `@ping-world/navigo/server`:

- `createWebSecurityHandler` for optional server-side authorization callbacks.
- `getWebSecurityHeaders` and `applyWebSecurityHeaders` for response headers.
- `isPathWithinPrefix` for normalized path-boundary checks.
- `classifyUserAgent` for analytics/indexing hints only.
- `withNavigoServer` to compose a Web Fetch handler.

Invalid `authorizePaths` configuration fails during handler creation instead of silently skipping authorization. Path checks normalize harmless encoding and reject encoded separators and traversal. The Next.js Proxy currently adds conservative headers and no-index rules; it does not claim to authenticate users.

**Client-side route guards are not security boundaries.** Protected pages, API routes, server actions, files and database rows must enforce authentication and authorization independently. User-Agent strings are spoofable and must never be used as proof of identity or authorization. Do not block ordinary clients or crawlers by default.

## Release and package status

The package is prepared inside the monorepo and is exercised by the repository's Navigo test script. It is not published to npm. It remains private and unlicensed until the release owner selects a licence, confirms ownership/access to the `@ping-world` npm scope, and validates the packed artifact from a separate consumer project.

## Migration policy

The application adopts Navigo incrementally while keeping Next.js as its rendering framework:

1. Keep the compatibility facade while the framework-neutral engine is tested independently.
2. Use the new engine in the Next provider and Proxy adapter.
3. Use `NavigoLink` for internal route anchors and `useNavigoRouter` for programmatic `push`, `replace` and `back` transitions.
4. Keep Next.js route rendering and non-navigation operations such as `refresh`, `forward` and route prefetch behind the adapter. External origins, downloads, mail/telephone links and fragment-only anchors retain native browser behavior.
5. Add parity tests for every behavior still supplied by the compatibility facade.
6. Remove legacy code only after repository-wide reference search, browser E2E, clean-consumer build, test and platform checks prove it is unused.

The root test pipeline includes `verify:navigo-links` to prevent new `next/link` imports and direct Next router push/replace/back calls outside the adapter. The package remains private until its external-consumer and release checks are complete.
