# Ping World — Hybrid Platform Architecture

## Product direction

Ping World is a hybrid, adaptive multi-utility platform. The existing Next.js application remains the web product. Desktop and mobile are first-class clients with platform-appropriate interaction models; they are not thin wrappers around the website.

## Non-negotiable architecture principles

1. **Shared domain, separate presentation.** Share pure TypeScript business logic, tool metadata, validation, task orchestration, settings contracts and design tokens. Do not force web, desktop and mobile to share every UI component.
2. **Progressive capability.** Every capability declares what it needs (browser API, native file access, worker, network, storage, GPU, etc.). The app selects the best available implementation and falls back safely.
3. **Adaptive by context.** Layout and interaction respond to available width/height, orientation, pointer/touch/keyboard, safe areas, reduced motion/transparency, memory and processing capability.
4. **Local-first where practical.** Prefer local processing for private files and media. Network-dependent features state their requirements clearly. Never silently upload user files.
5. **Bounded resource use.** Large files are streamed or processed in chunks where supported. Use bounded concurrency, cancellation, progress, cleanup and back-pressure.
6. **Accessible by default.** Keyboard navigation, screen-reader semantics, visible focus, adequate contrast, scalable text and reduced-motion support are required.
7. **Brand continuity.** Preserve Ping World's navy, violet, blue and cyan identity, typography and restrained glass treatments. Effects are progressive enhancement, not a requirement for legibility.
8. **No platform lock-in.** Domain packages must not import React, Next.js, React Native, Tauri, Electron, browser globals or Node APIs.

## Platform strategy

- **Web:** Keep the existing Next.js 16 application and its current routes/deployment. Refactor incrementally to consume shared packages.
- **Desktop:** Tauri 2 shell with a dedicated React + Vite renderer. Native file/system capabilities are exposed through narrow adapters and explicit permissions. Do not embed the hosted website as a substitute for an offline desktop client.
- **Mobile:** Expo / React Native with native navigation, safe-area-aware layouts, native pickers and touch-first controls. Do not treat the web app as the mobile UI.
- **Shared packages:** Framework-agnostic core, product configuration, design tokens, platform contracts and tool catalogue.

## Capability model

A tool describes its capabilities and supported execution modes. A runtime adapter reports what the current platform can do. A resolver chooses the highest-priority compatible implementation and returns a clear unsupported result when none is available. Capability detection must be feature-based, not based only on user-agent strings.

## Interaction services

Alerts, confirmations, prompts, toasts, sound and haptics are requested through a platform-neutral interaction contract. Each client provides its own renderer and native feedback adapter. Dialog requests are queued; each request settles exactly once; unmounting or cancellation cannot leave unresolved promises.

## Media and file processing

- Keep file handles and large binary payloads out of global state.
- Prefer streams, transferable buffers and chunked pipelines over repeated full-file copies.
- Provide cancellation and progress events.
- Validate MIME types and file signatures where relevant; do not trust filename extensions.
- Use web workers, native workers or platform-specific processors behind the same task contract.
- Treat file permissions as scoped capabilities and request access only when needed.

## Repository layout target

```text
apps/
  web/       # future migration only; existing Next root stays in place initially
  desktop/   # Tauri + React/Vite
  mobile/    # Expo + React Native
packages/
  core/      # pure domain logic and orchestration
  config/    # canonical product/company metadata
  contracts/ # platform ports and capability types
  tokens/    # brand and semantic design tokens
  catalogue/ # tool definitions without UI component imports
docs/
  platforms/ # architecture, decisions, implementation status
```

The first migration is additive. Do not move the current Next app or alter deployment assumptions until the new clients and shared packages are validated.

## Current implementation sequence

1. Establish platform-neutral contracts, tokens, product config and task primitives.
2. Add a serializable tool catalogue; retain a web-only adapter for existing Lucide icon components.
3. Introduce a queued interaction service and adapt the existing web provider without breaking its API.
4. Add desktop shell and validate native file workflows.
5. Add mobile shell and validate native navigation, safe areas and file workflows.
6. Move individual tools behind shared domain services incrementally.
7. Add CI checks for type safety, lint, unit tests, bundle size and platform builds.

## Decision record

- Keep the existing web app at the repository root during the first phase.
- Use Tauri for desktop and Expo for mobile; each has a dedicated UI.
- Do not add a second package manager or regenerate the lockfile as a side effect of architecture scaffolding.
- Pin compatible native dependencies using the relevant Expo/Tauri tooling when the app shells are introduced.
- Every meaningful milestone must include build/typecheck evidence; never report an unrun check as passing.
