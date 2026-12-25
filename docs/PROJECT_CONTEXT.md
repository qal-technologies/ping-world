# Ping World — Project Context

This document is the durable hand-off brief for contributors and AI-assisted development. Update it when architecture decisions or product scope change.

## Product

Ping World is a hybrid, dynamic and adaptive multi-utility platform. It includes productivity, creator, media, document, communication and everyday utility tools. It must work across web, desktop and mobile with a coherent brand and platform-appropriate user experience.

Live web product: https://ping-world.vercel.app  
Repository: https://github.com/qal-technologies/ping-world  
Active development branch: `platforms-integration`  
Parent brand: Basic Alley  
Developer brand: Poshcodes

## User's product and engineering expectations

- Build real functionality, not presentation-only mockups.
- Keep the architecture modular, scalable, maintainable and efficient.
- Make the product hybrid and highly adaptive by default.
- Preserve the current Ping World visual identity and existing website functionality.
- Avoid generic AI-generated-looking interface patterns. Use purposeful layouts, accurate icons, mature hierarchy and restrained effects.
- Preserve themed alerts, confirms, prompts, notifications, sound and haptics, but implement them through portable contracts and platform-specific adapters.
- Desktop should use space well: side navigation, tabs, keyboard shortcuts, multi-pane workspaces and drag/drop where appropriate.
- Mobile should feel native: bottom navigation where appropriate, touch-first controls, safe areas, portrait/landscape adaptation and native file pickers.
- Adapt to screen size, orientation, input method, accessibility preferences and device capability.
- Prefer free or low-cost implementation paths, while documenting premium infrastructure options when relevant.
- Do not silently upload private user files. Prefer local processing and clear permission boundaries.
- Be honest about checks: never claim a build, test, typecheck or deployment passed unless it was actually run.

## Existing web application

- Next.js 16, React 19, TypeScript, Tailwind CSS 4.
- Existing app stays at the repository root during the initial migration.
- Existing package manager is npm and the repository has package-lock.json. Do not introduce a second package manager or change lockfile assumptions casually.
- Existing brand palette: navy/near-black background, violet primary (#985cff), blue secondary (#2255fd), cyan accent (#22d4fd), plus semantic success/warning/danger colors.
- Existing typography: Syne display, Space Grotesk body, JetBrains Mono.
- Existing company metadata source: src/lib/config/company.ts. It is the canonical source to reconcile against; src/lib/general/data.ts also contains older duplicated companyData values that should not be blindly propagated.
- Existing tool registry: src/lib/general/data.ts. It currently mixes Lucide React components with serializable tool metadata. New cross-platform catalogue should use icon-name strings and platform adapters, while the web UI can keep a compatibility layer.
- Existing modal provider: src/components/ui/AppModalProvider.tsx. It currently stores only one resolver; concurrent prompts can overwrite earlier promises. Refactor carefully to queue dialogs and preserve its public hook API.
- Existing web UI uses Sonner and custom themed modal components. Preserve the user's theme and API compatibility where possible.

## Platform architecture

- Web: existing Next.js app.
- Desktop: Tauri 2 + dedicated React/Vite renderer. Avoid simply wrapping the hosted website; desktop must support local workflows and platform-native capabilities. Use narrow, explicit filesystem permissions.
- Mobile: Expo / React Native with a dedicated native UI and navigation.
- Shared: framework-agnostic TypeScript packages for domain logic, product configuration, design tokens, platform contracts, capability resolution, task orchestration and serializable tool definitions.
- Share business logic, not every UI component. Each platform gets its own renderer and interaction patterns.
- Feature detection must be capability-based, not user-agent-based.
- Large media/file operations need bounded concurrency, cancellation, progress, cleanup and streaming/chunked processing where possible.

## Current tool families

Quizzable, Creator Hub, Anonymous Link, Text Editor, Media Editor, Country Directory, URL Shortener, QR Code Generator, Color Palette, Password Generator, Word Counter, Tournament Table, IP Locator, Multi Calculator, Secure Encryption, PDF & Word Tool, AutoCorrect Studio, Audio Synthesizer & Editor, Alert & Toast Center, Modular Email Builder, Glassmorphism Style Decorator, Chat & Post Mimicry.

Availability may differ by platform depending on native capability, security, performance and product readiness. Do not claim every tool is fully implemented on every platform before it is.

## Platform client baseline

- Desktop scaffold: `apps/desktop`, Tauri 2 + React 19 + Vite 8.4.
- Mobile scaffold: `apps/mobile`, Expo SDK 58 stable + React Native 0.88 + React 19.3.
- The platform clients currently expose a native workspace shell and tool catalogue. Tool engines are explicitly marked as planned until ported; do not describe them as working native tools yet.
- Native file operations are represented by shared ports. The Tauri shell currently has only core permissions and no filesystem plugin grants.

## Implementation status

Initial shared foundation has been added on `platforms-integration`:
- docs/platforms/architecture.md
- packages/core: capability matching and bounded task orchestration
- packages/config: platform-neutral product metadata
- packages/tokens: shared brand tokens
- packages/contracts: interaction and feedback ports
- packages/catalogue: serializable tool definitions

This is scaffolding, not yet wired into the web app and not yet validated by a full build. Next steps:
1. Add package resolution/workspace strategy without breaking npm lockfile or Vercel deployment.
2. Add unit tests for capability resolution and task cancellation/concurrency.
3. Refactor modal provider into a queued, promise-safe interaction service.
4. Wire existing web catalogue through a backward-compatible Lucide adapter.
5. Scaffold desktop and mobile clients, then validate their toolchains.
6. Migrate individual tool engines incrementally and add CI/build checks.

## Build validation
A GitHub Actions workflow checks the desktop renderer build and the mobile Expo dependency compatibility/typecheck. Full native Tauri packaging and physical Android/iOS validation remain separate tasks.

## Working rules

- Work on `platforms-integration`; do not commit to `main`.
- Inspect existing files before modifying them.
- Prefer additive changes and compatibility adapters over broad rewrites.
- Keep package boundaries free of React, Next, React Native, Tauri and browser globals unless explicitly a platform adapter.
- Use exact, maintained library versions compatible with the selected platform SDK. For Expo, use `npx expo install` for native dependencies.
- Every permission should be least-privilege and feature-specific.
- Document architectural decisions in `docs/platforms/architecture.md` and progress in `docs/platforms/implementation-status.md`.
