# @ping-world/navigo

Framework-agnostic navigation policy and URL-safety primitives maintained in the Ping World monorepo.

> This package is under active hardening. It is not yet published and must not replace the existing Ping World navigation integration until its compatibility, browser, server and platform test matrices pass.

## Current package surface

- Isolated `NavigationEngine` instances (no process-wide singleton).
- Same-origin URL resolution and query serialization.
- Exact, parameter, single-wildcard and catch-all route matching.
- Fail-closed route guards and navigation hooks.
- Explicit router adapter contract.
- Bounded history and disposal.
- Tab-scoped storage adapter with memory fallback; no cookie or `window.name` fallback.

## Build and test

```bash
npm run build --prefix packages/navigo
npm test --prefix packages/navigo
npm pack --dry-run --prefix packages/navigo
```

The engine does not authenticate users. Client-side route guards are a user-experience layer only; every protected API and server-rendered resource must enforce authorization independently.

## Release status

Not published. Before release, review the MIT licence choice, npm scope ownership, packed contents and consumer compatibility in a separate project.
