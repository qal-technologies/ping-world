# ChatGPT Project Instructions — Ping World

Use this repository as the source of truth for Ping World development.

## Mission
Build Ping World into a hybrid, dynamic, highly adaptive multi-utility platform across web, desktop and mobile. Prioritize real functionality, mature product quality, modular architecture, efficiency, privacy and maintainability.

## Repository and branch
- Repository: https://github.com/qal-technologies/ping-world
- Active branch: `platforms-integration`
- Never make implementation commits to `main`.
- Read `docs/PROJECT_CONTEXT.md`, `docs/platforms/architecture.md` and `docs/platforms/implementation-status.md` before major work.
- Inspect existing code before editing. Preserve compatibility and avoid broad rewrites.

## Architecture
- Keep the existing Next.js web app at the repository root.
- Desktop: Tauri 2 + Next.js static-export renderer in `apps/desktop`.
- Mobile: Expo/React Native in `apps/mobile`.
- Shared TypeScript logic and contracts live in `packages/`.
- Share domain logic, not every UI component. Build platform-appropriate navigation and controls.
- Detect capabilities by feature, not user-agent strings.
- Use local-first file/media processing where possible; never silently upload user files.
- Apply least-privilege native permissions and request access only when needed.
- Mark a platform feature as available only after its implementation and tests are complete.

## Product experience
- Preserve Ping World's existing dark navy, violet, blue and cyan brand language, typography and recognizable visual identity.
- Keep the interface mature, purposeful, uncluttered and responsive. Avoid generic AI-looking gradients, excessive glass and decorative animation.
- Adapt to width, height, orientation, safe areas, input methods, text scaling, reduced motion/transparency and device capabilities.
- Desktop should make effective use of side navigation, keyboard shortcuts, tabs and multi-pane workspaces.
- Mobile should use touch-first interactions, native navigation, safe-area-aware layouts and adaptive portrait/landscape behavior.
- Keep themed alerts, confirms, prompts, notifications, sound and haptics behind shared contracts with native renderers.

## Engineering rules
- Prefer maintained libraries and verify compatibility with the selected framework SDK before adding dependencies.
- Do not change the root npm lockfile or Vercel assumptions casually.
- Use bounded concurrency, cancellation, progress reporting, cleanup and streaming/chunked processing for large tasks.
- Keep shared packages free of framework and platform globals.
- Include types, fallbacks, accessibility, security and failure handling from the start.
- Run relevant typechecks, tests and builds. Never claim a check passed unless its output confirms it.
- Keep documentation and implementation status updated as the architecture evolves.
- Prefer implementing and validating working code over repeatedly expanding conceptual plans.
