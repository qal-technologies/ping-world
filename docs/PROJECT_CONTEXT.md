# Ping World — Project Context

This document is the durable hand-off brief for contributors and AI-assisted development. Update it when architecture decisions or product scope change.

## Product

Ping World is a hybrid, dynamic and adaptive multi-utility platform. It includes productivity, creator, media, document, communication and everyday utility tools. It must work across web, desktop and mobile with a coherent brand and platform-appropriate user experience.

Live web product: https://ping-world.vercel.app  
Repository: https://github.com/qal-technologies/ping-world  
Active development branch: `platforms-integration`  
Product identity: Ping World (independent app identity)  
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
- Existing brand palette (Classic profile): navy/near-black background, violet primary (#985cff), blue secondary (#2255fd), cyan accent (#22d4fd), plus semantic success/warning/danger colors.
- Pro appearance profiles: Classic, Pink, Green, Red, Blue, Orange, White and Paper. The shared `@ping-world/pw-color` engine provides semantic CSS variables and WCAG-aware foregrounds; profile selection also themes navigation, controls, logo treatment and ambient effects.
- Existing typography: Syne display, Space Grotesk body, JetBrains Mono.
- Canonical product metadata and platform identity: `packages/config/data/product.json` and `packages/config/data/identity.json`, exposed through `@ping-world/config`. `src/lib/config/company.ts` is a backwards-compatible website facade; `src/lib/general/data.ts` derives legacy `companyData` from it.
- Shared tool registry: `packages/catalogue` is the serializable source of truth. `src/lib/general/data.ts` is now a compatibility facade that exposes the web icon adapter and canonical company data. New cross-platform catalogue should use icon-name strings and platform adapters, while the web UI can keep a compatibility layer.
- Existing modal provider: src/components/ui/AppModalProvider.tsx. It currently stores only one resolver; concurrent prompts can overwrite earlier promises. Refactor carefully to queue dialogs and preserve its public hook API.
- Existing web UI uses Sonner and custom themed modal components. Preserve the user's theme and API compatibility where possible.

## Platform architecture

- Web: existing Next.js app.
- Desktop: Tauri 2 + a dedicated Next.js App Router renderer in `apps/desktop`, built with static export and bundled locally. No Vite renderer and no packaged Node server. Keep server-only web APIs and secrets out of the desktop client; use shared engines and explicit remote API adapters for network-dependent features. Use narrow, explicit filesystem permissions.
- Mobile: Expo / React Native with a dedicated native UI and navigation.
- Shared: framework-agnostic TypeScript packages for domain logic, product configuration, design tokens, platform contracts, capability resolution, task orchestration and serializable tool definitions.
- Share business logic, not every UI component. Each platform gets its own renderer and interaction patterns.
- Feature detection must be capability-based, not user-agent-based.
- Large media/file operations need bounded concurrency, cancellation, progress, cleanup and streaming/chunked processing where possible.

## Current tool families

Quizzable, Creator Hub, Anonymous Link, Text Editor, Media Editor, Country Directory, URL Shortener, QR Code Generator, Color Palette, Password Generator, Word Counter, Tournament Table, IP Locator, Multi Calculator, Secure Encryption, PDF & Word Tool, AutoCorrect Studio, Audio Synthesizer & Editor, Alert & Toast Center, Modular Email Builder, Glassmorphism Style Decorator, Chat & Post Mimicry.

Availability may differ by platform depending on native capability, security, performance and product readiness. Do not claim every tool is fully implemented on every platform before it is.

## Platform client baseline

- Desktop scaffold: `apps/desktop`, Tauri 2 + Next.js static export. It uses the same React/Next development stack without packaging the web app's server routes or server secrets. The renderer build is awaiting fresh CI validation.
- Mobile scaffold: `apps/mobile`, Expo SDK 58 stable + React Native 0.88 + React 19.3.
- The platform clients expose native workspace shells and a shared tool catalogue. The first Word Counter workflow is now wired to the shared text-analysis engine on desktop and mobile, pending client validation; other native tool engines remain planned. Do not mark a platform feature available until its implementation and tests are complete.
- Native file operations use shared ports with browser, Tauri and Expo adapters. Desktop access is limited to user-selected paths plus Ping World's app-cache temporary exports; mobile uses the system picker and app document storage. No broad filesystem access is granted.

## Navigation system

- `@ping-world/navigo` is the shared navigation authority. Internal routes go through the selected framework router adapter after Navigo policy checks; safe external HTTP(S) destinations run global hooks and use hard navigation.
- Use `NavigoLink` for app links and `useNavigoRouter()` instead of direct Next.js `useRouter` navigation actions. The migration guard rejects new `next/link` and direct `useRouter` imports outside the integration.
- Other frameworks integrate through `createRouterAdapter` / `createMappedRouterAdapter`; map their push/replace/refresh/prefetch and optional transient-state/back/forward actions, and provide a hard-navigation callback plus committed-location subscription.
- Client route guards are not authorization boundaries. Keep server-side authentication and authorization in every protected API, server action and data access path.

## Current implementation status

The `platforms-integration` branch contains the first cross-platform foundation layer:
- `packages/core`: capability matching, runtime snapshot construction, adaptive layout, bounded task orchestration, safe preference normalization, related-tool ranking, reusable date/math/text helpers, standalone Unicode-aware text segmentation, text analysis, codec-independent image processing and QR payload builders.
- `packages/catalogue`: serializable tool metadata plus curated cross-tool discovery relationships.
- `packages/config`, `packages/tokens` and `packages/pw-color`: shared product metadata, brand/design tokens, semantic colour palettes, contrast and theme state.
- `packages/contracts`: platform-neutral interaction, feedback, preferences, file, storage and media contracts.
- `packages/platform-web`: browser capability detection, opt-in Web Audio unlock, haptics, local storage, preference and chunked file adapters, reusable Web Audio analysis/editing, Canvas image crop/color-key with adjustable edge feathering/transparent-edge-trim/export operations, ImageBitmap/Canvas codecs and a WebP-first/JPEG-fallback storage optimizer that preserves animated/vector assets and PNG transparency.
- `apps/mobile/src/platform`: native runtime/accessibility detection, Expo Audio feedback, Expo Haptics, AsyncStorage, preferences, chunked file/share and themed interaction adapters.
- `apps/desktop/src/platform`: Tauri native file picker, chunked read/write and scoped export adapters.
- Desktop and mobile each render the shared interaction contract with native dialogs, prompts and toast notifications; request queueing and settlement are shared in `packages/core`. Editable sound/haptics/local-processing preferences are wired to each platform's local preference store; mobile sound uses one reusable, locally cached Expo Audio player; microphone and background-audio permissions are disabled.
- The web main layout automatically appends shared related-tool recommendations to catalogue-matched tool routes.
- The web QR generator consumes the shared QR payload builder and now exposes contact-card QR creation alongside URL, text, Wi-Fi, email, SMS and phone payloads. `packages/core/src/textSegmentation.ts` exports independent word, sentence, grapheme, line and paragraph segmenters plus counters for reuse across tools and algorithms. The Word Counter and rich-text editor both consume the shared `analyzeText` engine; grapheme-safe text helpers reuse the same segmenter rather than maintaining private copies. AutoCorrect now uses shared Unicode-aware word counts, language-aware gating and bounded fuzzy matching; its history and DOM listener APIs have safe snapshots and cleanup. QR payload construction validates contact/phone fields and escapes vCard data before encoding. Cloud-bound quiz images and response attachments are optimized locally before signed uploads; output MIME types/extensions follow the actual encoded format. PDF exports use bounded JPEG assets because the current jsPDF pipeline consumes JPEG reliably. Image-editor exports continue to honor the user's selected format.
- Website SEO metadata, structured application data and the generated web manifest consume `packages/config/data/product.json`; the duplicated static manifest has been removed.
- Desktop and mobile shells consume the shared catalogue/config/core foundations; native tool engines remain planned until implemented and validated.

GitHub Actions now checks the root Next.js production build, desktop Next.js typecheck and static export and shared-core tests, plus Expo compatibility and mobile TypeScript. Full Tauri packaging and physical Android/iOS validation remain separate gates. Vercel has recently returned a build-rate-limit status for new branch commits; this is an infrastructure limit, not a confirmed application build error.

## Working rules

- Work on `platforms-integration`; do not commit to `main`.
- Inspect existing files before modifying them.
- Prefer additive changes and compatibility adapters over broad rewrites.
- Keep package boundaries free of React, Next, React Native, Tauri and browser globals unless explicitly a platform adapter.
- Use exact, maintained library versions compatible with the selected platform SDK. For Expo, use `npx expo install` for native dependencies.
- Every permission should be least-privilege and feature-specific.
- Document architectural decisions in `docs/platforms/architecture.md` and progress in `docs/platforms/implementation-status.md`.


### Tool quality pass — 25 December 2026

- Quiz evaluation, weighted checkbox scoring, answer deduplication and draft validation are shared in `packages/core`; both the builder and save route use the validator. Direct branch cycles and broken targets are rejected, and category totals include unanswered questions on the participant's actual path. CSV exports quote values, guard spreadsheet formula injection and use the shared download helper.
- Media routing accepts image/audio/video files and selects the matching editor. Audio decoding, sample analysis, waveform generation, stereo-preserving WAV trimming, batch segment extraction and fade processing live in the reusable platform-web engine; the audio UI exposes selected-range preview, fade-in/out and multi-range batch WAV downloads. The image editor delegates crop, color-key removal and MIME-verified canvas export to a reusable platform-web engine. Device-memory capability detection lowers image pixel limits on constrained devices.
- Profile-picture and business-card exports use the shared PNG encoder and the html2canvas CSS-color compatibility layer. Business-card QR generation is shared in core and returns a validated website URL, mailto link or vCard.
- Anonymous inbox preferences are stored in Supabase Auth user metadata because the deployed `profiles` table does not contain the newer preference columns. Anonymous sends and public-board reads use server routes with the service role; public-board reads additionally require an enabled owner preference and a trusted paid tier/active AnonLink entitlement. Message read/delete actions remain recipient-scoped through RLS.
- The deployed `messages` table requires both legacy `text` and current `content` fields; anonymous sends populate both and store the optional quick-reply label in `sender_tag`. No production database schema or policy was changed during this pass.
- The production database still has an unrestricted anonymous INSERT policy. `DATABASE_SCHEMA.sql` now contains the intended policy removal, but it has **not** been applied to the live database. Until it is applied, direct Supabase inserts can bypass the application endpoint's in-memory rate limiter. A persistent shared rate limiter is also still required for production.
- The current image editor is not yet at mature layer-based editor parity; it still lacks non-destructive layers/masks and a full undoable adjustment stack. The audio editor currently exports WAV trims, not MP3/AAC; multi-segment batch export, fades and tempo/pitch controls remain future work. Video trim relies on browser MediaRecorder and browser-supported WebM output, not a full timeline or guaranteed MP4 encoding.
- Google Forms/SurveyJS research confirms that robust quiz parity needs reliable answer keys/feedback, required-field behavior, section branching, schema validation, logic linting, autosave and partial response support. These are quality targets, not claims that every item is already implemented.
- Added regression tests for audio WAV encoding, image color-key pixels, business-card QR payloads, quiz branch cycles, shared answer deduplication and Pro colour contrast. Latest CI confirms the root test pipeline and web, desktop and mobile checks pass.

- Browser video trim uses MediaRecorder with explicit WebM output, cancellation, track cleanup and a 250 MB output bound; it is not yet a full timeline editor.

- Quiz builder draft writes are serialized and revision-checked so a slower earlier save cannot overwrite a newer edit; participant-side offline draft recovery remains in place.


## Current shared tool architecture

- `packages/catalogue` is the serializable source of truth for tool IDs, routes, categories, icons, accents, versions/readiness, short and detailed descriptions, keywords, related tools, access requirements and execution capabilities. Web and native platforms map icon keys to their own icon systems.
- `packages/config/data/billing.json` owns billing tiers, flexible add-ons and limits; `packages/config/data/appearance.json` owns Pro interface styles. The web premium module is a compatibility layer, not a second pricing database.
- `packages/core` contains reusable quiz evaluation/validation/piping, media file routing, anonymous message normalization and quiz response upload path validation.
- `packages/platform-web` contains browser-specific image, DOM capture, audio and video engines. UI components should orchestrate these engines rather than own the processing algorithms.
- The Media Editor has a single upload surface and conditionally mounts the image, audio or video editor after file classification. Profile picture and business card creation remain separate workspace modes.

Current limitations are tracked in `docs/platforms/implementation-status.md`: server-side quiz branch replay is not yet complete; anonymous rate limiting is still process-local; web audio/video processing is intentionally lightweight and is not a replacement for a native desktop multitrack editor; media export visual regression tests remain outstanding.


## Tool quality and cross-platform configuration

Ping World's tools are not considered complete merely because their pages exist. Quiz, Media and AnonLink remain under functional parity and end-to-end validation.

- Tool metadata is centralised in `packages/catalogue/src/index.ts`, including separate short/detailed descriptions, keywords, icon/accent, related tools, access and execution metadata.
- Pricing, tier limits, flexible add-ons and comparison content live in `packages/config/data/billing.json`; Pro appearance presets live in `packages/config/data/appearance.json`. Platform surfaces should derive these values from the shared package.
- Web media processing is local-first and bounded. Image, audio and video engines live in `packages/platform-web`; UI components should pass data/state to engines rather than own algorithms.
- The Media Editor uses one Editor workspace and selects image/audio/video editing based on the detected file type. Browser audio/video work is deliberately limited to protect device memory and responsiveness; desktop-native processing remains future work.
- Quiz scoring/validation/piping logic is shared in `packages/core`. Keep client previews and server-persisted scores aligned by using the same engine functions.
- AnonLink separates recipient-visible sender identity from technical abuse prevention. Custom URLs require the database migration and must resolve through both the public inbox and public board routes.

- Brand typefaces (Syne, Space Grotesk and JetBrains Mono) are bundled locally for web/desktop rendering; do not reintroduce build-time `next/font/google` imports.

- Search discovery derives primary tool entries from the canonical catalogue. Avoid maintaining separate title/description/keyword lists for the same tool; represent only distinct sub-workflows as separate search features.
- Media upload and export budgets live in the shared platform-web limits module. Tool metadata references that module instead of repeating file-size numbers.

- AnonLink public boards must never return unapproved messages. The recipient explicitly approves each message, and the public-board setting is a separate visibility gate.
- Browser audio/video engines include bounded normalization, speed and mute operations; always preserve combined output-size and adjusted-duration limits.

- Root scripts expose `npm run typecheck`, `npm run test:core`, `npm run test:platform-web` and `npm test` for repeatable validation of shared packages.

- Reusable quiz routing now lives in packages/core and is called by the web taker. Continue using this engine for desktop/mobile and server-side path verification rather than duplicating branch logic in React.
- Quiz saves use the authenticated /api/quizzes/[id] route; moderation flags and ownership are enforced server-side. Continue migrating repeated client database operations behind APIs while retaining local-first cache fallbacks.
- AnonLink inbox reads and message actions are API-backed. Do not expose sender identity; public boards return approved messages only, and message moderation remains recipient-controlled.
- Pro appearance preferences are stored in the shared preferences contract and product configuration. Web applies Pro-only navigation, visual effects and optional locally compressed WebP background images.

- AnonLink supports recipient-managed custom word/phrase filters through a shared core matcher and authenticated settings API. Matching submissions are not persisted; sender-facing copy discloses that recipient filters may apply.
- Quiz library synchronization and counts are API-backed. HybridStorage keeps local-first reads but obtains remote quiz data through authenticated, paginated routes.
## Media, quiz and AnonLink hardening — 26 December 2026

- The Media Studio route already uses one Editor workspace and classifies image, audio and video uploads through the shared core media router. Keep this conditional editor model; do not add separate top-level audio/video tabs.
- Image editing exports through the framework-independent platform-web image editor engine. Profile-picture and business-card exports share the DOM capture engine, which uses html2canvas-pro 2.7.0 for modern CSS colour support. The capture engine now waits briefly for image/font decoding and reduces requested resolution to fit the device pixel budget.
- The root package already uses html2canvas-pro 2.7.0; do not add the legacy html2canvas package or blindly bump versions to address an OKLCH error. Search for direct legacy imports before changing this dependency.
- Business-card QR payloads prefer a normalized HTTP(S) website, then a mailto destination, then a vCard. Keep QR payload generation in packages/core and preserve tests.
- Audio and video processing remain separate reusable engines in packages/platform-web, with browser-side size, duration, cancellation and output limits. This is bounded web editing, not yet full desktop-grade timeline editing.
- Quiz validation, scoring, routing, piping, analytics and response-media path checks are shared in packages/core. Route/category matching must remain case-insensitive where the taker engine is case-insensitive.
- AnonLink custom-link IDs are stored on profiles and resolved by the public inbox API. The SQL migration also contains atomic inbox capacity and quiz quota enforcement; apply and validate migrations before deployment.
- Shared configuration is split by domain under packages/config/data: product metadata, platform identity, billing and Pro appearance. The tool catalogue separately owns typed short and detailed descriptions, keywords, icon/accent, platform readiness, access and execution metadata. Extend these sources rather than adding competing configuration files.
- Pro appearance settings already support theme styles, navigation layouts, visual effects and locally WebP-compressed background images. Keep entitlement checks and preferences in shared configuration/contracts.
## Configuration domains and Quiz builder extraction — 26 December 2026

- Shared configuration is split into `packages/config/data/product.json`, `identity.json`, `billing.json` and `appearance.json`. The former monolithic `product.json` was removed.
- Typed domain modules live in `packages/config/src`; `@ping-world/config` remains the single aggregate entry point and also exposes explicit product, identity, billing and appearance subpaths.
- Billing now owns tier prices, usage limits, flexible entitlements, comparison rows and shared tool benefit copy. Pro appearance presets and minimum-tier configuration live separately in appearance data.
- Pricing UI derives tier and flexible-tool benefit copy from shared billing config; only icon component and Tailwind class mappings remain presentation-specific.
- Quiz question grouping, movement within groups, category reordering, category assignment and category disbanding now live in `packages/core/src/quizBuilder.ts`. The web builder delegates these operations to the shared engine.
- Category reordering now preserves unrelated question slots while swapping the relative order of the two category groups.
- The config package has its own TypeScript compilation/test target, included in the root `npm test` command.
## Latest configuration, Quiz and export pass — 26 December 2026

- The monolithic `packages/config/product.json` has been removed. Product, identity, billing and appearance data are separate JSON domains, with typed domain modules, one aggregate import and package subpath exports.
- Billing benefit copy is shared data, not duplicated in the pricing page. UI-only icon components and Tailwind colour classes remain renderer concerns.
- Desktop's identity verification script now reads the product and identity domain files separately.
- Desktop `html2canvas-pro` is aligned to 2.7.0, matching the root web dependency.
- Quiz builder grouping, category assignment, question movement, category movement and disbanding are now reusable core operations. The web builder delegates to these helpers.
- The question explanation dialog is extracted from the oversized builder. Its save operation now uses one functional state update, avoiding a stale-state overwrite that could discard the explanation text.
- CI now runs root typecheck and all shared tests, plus the dedicated config tests in desktop validation.
## Configuration and Quiz domain boundaries — 26 December 2026

- Canonical product configuration is split under packages/config/data: product.json, identity.json, billing.json and appearance.json. Use focused TypeScript imports from @ping-world/config/product, /identity, /billing and /appearance; the aggregate @ping-world/config entry remains for convenience.
- The tool catalogue remains independently owned by packages/catalogue. Do not move tool definitions back into product metadata or create duplicate catalogues.
- Quiz domain interfaces live in packages/contracts/src/quiz.ts. The Next.js quiz route keeps compatibility type re-exports only; reusable components and storage adapters should depend on shared contracts.
- Shared browser haptics live in packages/platform-web. Framework-independent draft persistence ordering lives in packages/core/src/serializedWriteQueue.ts.
- Quiz category labels are validated case-insensitively because branch routing normalizes category tokens. The editor is keyed by quiz ID to prevent stale state across assessment switches.
- Authenticated quiz API requests send Supabase access tokens using Authorization: Bearer headers. Server-side body-token compatibility remains temporarily for older clients.

