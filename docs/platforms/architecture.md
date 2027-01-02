# Ping World — Hybrid Platform Architecture

## Product direction

Ping World is a hybrid, adaptive multi-utility platform. The existing Next.js application remains the web product. Desktop and mobile are first-class clients with platform-appropriate interaction models; they are not thin wrappers around the website.

## Non-negotiable architecture principles

1. **Shared domain, separate presentation.** Share pure TypeScript business logic, tool metadata, validation, task orchestration, settings contracts, design tokens and the semantic colour engine. Do not force web, desktop and mobile to share every UI component.
2. **Progressive capability.** Every capability declares what it needs (browser API, native file access, worker, network, storage, GPU, etc.). The app selects the best available implementation and falls back safely.
3. **Adaptive by context.** Layout and interaction respond to available width/height, orientation, pointer/touch/keyboard, safe areas, reduced motion/transparency, memory and processing capability.
4. **Local-first where practical.** Prefer local processing for private files and media. Network-dependent features state their requirements clearly. Never silently upload user files.
5. **Bounded resource use.** Large files are streamed or processed in chunks where supported. Use bounded concurrency, cancellation, progress, cleanup and back-pressure.
6. **Accessible by default.** Keyboard navigation, screen-reader semantics, visible focus, adequate contrast, scalable text and reduced-motion support are required.
7. **Brand continuity.** Preserve Ping World's navy, violet, blue and cyan identity, typography and restrained glass treatments. Effects are progressive enhancement, not a requirement for legibility.
8. **No platform lock-in.** Domain packages must not import React, Next.js, React Native, Tauri, Electron, browser globals or Node APIs.

## Platform strategy

- **Web:** Keep the existing Next.js 16 application and its current routes/deployment. Refactor incrementally to consume shared packages.
- **Desktop:** Tauri 2 + a dedicated Next.js App Router client renderer in `apps/desktop`, exported as static assets and bundled locally by Tauri. This keeps the same React/Next toolchain and removes the Vite renderer without shipping a Node server. The root web app contains server route handlers and dynamic routes, so its entire route tree is not statically reusable. Share domain engines, product config, contracts and selected client-safe components; keep server APIs and all privileged secrets on the web backend. Never bundle service-role, payment or provider secrets into desktop/mobile clients.
- **Mobile:** Expo / React Native with native navigation, safe-area-aware layouts, native pickers and touch-first controls. Do not treat the web app as the mobile UI.
- **Shared:** Framework-agnostic core, product configuration, design tokens, platform contracts and tool catalogue. Web-specific browser APIs live in `packages/platform-web`; native mobile adapters live with the Expo app.

## Navigation architecture

- `@ping-world/navigo` is the navigation policy and orchestration layer; the host framework router is an execution adapter, not the application's navigation authority.
- Internal HTTP(S) routes are the default and are normalized/dispatched to the active SPA router. External HTTP(S) destinations are rejected unless the individual navigation call explicitly sets `external: true`; opted-in external destinations run global Navigo hooks and use full-document navigation, never SPA push/replace.
- Credentials, dangerous schemes, malformed URLs, encoded path separators, traversal and ambiguous backslash URLs are rejected. External origins do not inherit internal route guards; only global navigation hooks apply.
- Framework adapters are explicit callback mappings. `createRouterAdapter` supports host URL reading, push/replace, hard navigation, soft route refresh, hard document refresh, prefetch, transient state, native back/forward and committed-location subscriptions without importing a framework. Adapter replacement and engine disposal release old subscriptions and adapter-owned resources.
- The Next.js integration maps push/replace/back/forward/refresh/prefetch through Navigo. Back and forward use guarded in-app history; transient same-route markers use adapter-owned pushState/replaceState and native history traversal methods. Downloads, modified clicks, explicit new-window targets and native mail/telephone actions retain browser semantics. `NavigoLink` exposes the matching `external` prop, defaulting to false.
- A custom adapter can replace the default Next adapter without replacing the engine's policies, hooks or history. Custom adapters own their location subscription and lifecycle cleanup.
- Client route guards are UX controls only. Server APIs, protected pages, server actions and data access must independently authorize requests.

## Capability model

A tool describes its capabilities and supported execution modes. A runtime adapter reports what the current platform can do. A resolver chooses the highest-priority compatible implementation and returns a clear unsupported result when none is available. Capability detection must be feature-based, not based only on user-agent strings. Detection reports API availability only; it must not silently request permissions or claim that a camera, microphone or filesystem operation is authorized.

## Shared settings and persistence

- `UserPreferences` is a versioned, normalized shared model for theme, density, motion, transparency, sound, haptics and privacy defaults.
- `PreferencesPort` and `StoragePort` keep persistence independent of UI frameworks.
- Browser and desktop WebView use local storage for lightweight, non-secret preferences. Mobile uses AsyncStorage for lightweight, non-secret preferences.
- Never store secrets or large file payloads in these preference stores. Sensitive material requires a purpose-built secure storage design.
- Local processing is preferred by default; network processing and analytics require explicit product decisions and consent.
- HybridStorage keeps IndexedDB mechanics in `src/lib/storage-cache.ts` and pure account-generation/queue-key contracts in `packages/core/src/storageOwner.ts`; `src/lib/storage-utils.ts` remains the compatibility facade while consumers migrate. Every async owner-scoped operation must capture an owner generation and reject stale completion rather than consulting a mutable active owner after an await.

## Interaction and feedback services

Alerts, confirmations, prompts, toasts, sound and haptics are requested through platform-neutral contracts. Each client provides its own renderer and native feedback adapter. Dialog requests must be queued; each request settles exactly once; unmounting or cancellation cannot leave unresolved promises.

- Web dialogs use the existing themed modal provider, which queues concurrent requests.
- Web and desktop use Web Audio only after a trusted user gesture unlocks the audio context. Sound is opt-in and disabled by default. Web and desktop settings control the shared sound preference. Mobile uses one reusable Expo Audio player with a tiny locally cached cue; microphone and background-audio permissions are disabled.
- Web haptics are feature-detected through the browser vibration API; mobile uses Expo Haptics. Unsupported feedback is a no-op and never blocks the primary task.
- Desktop and mobile now provide platform-native alert, confirm, prompt and toast renderers on the shared request queue. The renderers still require device-level accessibility and lifecycle smoke testing. Native audio and haptic adapters now exist on all three clients; physical-device behavior and lifecycle smoke tests remain outstanding.

## Tool catalogue and discovery

The catalogue is serializable and contains platform readiness states. UI renderers map icon names to their own icon libraries. Related-tool discovery is shared and deterministic: curated relationships rank first, then category, tag and keyword overlap. It excludes the current tool and filters out tools unavailable on the active platform. It requires no tracking or personal data. Each renderer owns the recommendation presentation.

## Media and file processing

- Keep file handles and large binary payloads out of global state. Platform file adapters expose opaque IDs rather than native paths or raw file contents.
- Prefer streams, transferable buffers and chunked pipelines over repeated full-file copies.
- Provide cancellation and progress events.
- Validate MIME types and file signatures where relevant; do not trust filename extensions.
- Keep text segmentation primitives (`segmentWords`, `segmentSentences`, `segmentCharacters`, `segmentLines`, `segmentParagraphs` and their counters) independently exported from the core package; higher-level text analysis composes these primitives instead of maintaining private duplicates. Grapheme-aware text utilities and every editor/counter UI should consume these shared functions rather than reimplementing segmentation or count rules. Where `Intl.Segmenter` is unavailable, the grapheme fallback preserves combining marks, emoji modifiers, common ZWJ sequences, flag pairs and CRLF clusters.
- Use web workers, native workers or platform-specific processors behind the same task contract.
- Treat file permissions as scoped capabilities and request access only when needed.
- Shared file/media contracts are implemented with browser, Tauri and Expo adapters for user-selected files, bounded chunk reads/writes, cancellation checks, cleanup, and optional share/release operations. Browser fallback exports are capped to avoid unbounded memory use. Native file operations are not yet connected to individual tool engines.

## Repository layout

```text
apps/
  desktop/   # Tauri + Next.js static export
  mobile/    # Expo + React Native
packages/
  core/        # framework-agnostic domain logic and orchestration
  config/      # canonical product metadata
  contracts/   # platform ports and capability types
  tokens/      # brand and semantic design tokens
  pw-color/    # framework-independent palettes, WCAG contrast and mutable theme state
  catalogue/   # serializable tool definitions and discovery metadata
  platform-web/# browser runtime, feedback and storage adapters
  navigo/      # framework-agnostic navigation engine and adapters
  security/    # domain-neutral security signal and policy orchestration
docs/
  platforms/ # architecture, decisions, implementation status
```

The existing Next.js application remains at the repository root. Do not move it or alter deployment assumptions without a separate validated migration.

## Current implementation sequence

1. Smoke-test native file picker/read/write/share workflows on supported operating systems.
2. Add native mobile audio feedback and complete runtime capability reporting.
3. Smoke-test shared dialogs, toasts, haptics, settings, navigation and file workflows on actual desktop/mobile devices.
4. Reconcile all tool routes and catalogue metadata; audit the existing website for incomplete functionality, security, accessibility, performance and UX consistency.
5. Upgrade existing tools in priority order using shared domain engines and platform-specific interfaces.
6. Add further tools only when existing workflows and quality gates are stable.

## Decision record

- Keep the existing web app at the repository root.
- Use Tauri for desktop with a Next.js static renderer and Expo for mobile. Keep server-only features behind authenticated remote API contracts.
- Do not add a second package manager or regenerate the root npm lockfile as a side effect of architecture scaffolding.
- Keep native dependencies aligned with the selected Expo SDK using Expo's compatibility tooling.
- Keep native permissions least-privilege and feature-specific.
- Every meaningful milestone must include build/typecheck/test evidence; never report an unrun check as passing.


## Reusable tool engines

- Keep quiz definitions, evaluation, weighted scoring, answer deduplication and draft/branch validation in `packages/core`. React builders and response screens are adapters; they must not own the canonical scoring or validation rules.
- Keep browser-specific audio and image processing in `packages/platform-web`. The Web Audio engine owns decode/analysis/stereo WAV trim; the image canvas engine owns crop, color-key pixels and verified MIME export. Native clients should implement platform-specific media adapters against shared domain contracts rather than importing browser globals.
- Keep business-card QR selection in core: validated HTTP(S) website first, mailto second, vCard fallback.
- Public anonymous inbox access must not be granted through broad table SELECT policies. Public board reads go through a server endpoint that checks the recipient's trusted paid entitlement and explicit public-board preference before selecting active messages. Private inbox reads/updates/deletes remain recipient-scoped by RLS.
- Store user-editable inbox preferences in Auth user metadata only as preferences; never use user metadata as the trusted source of tier or paid entitlement. The profile tier and active flexible entitlement are checked server-side.


## Shared tool engines and configuration

The serializable tool catalogue is maintained in `packages/catalogue/src/index.ts`. Each tool entry carries a stable ID, route, category, tag, icon key, accent, version/readiness, short and detailed descriptions, keywords, related tool IDs, access requirements and execution capabilities. Web-only icon components are mapped in `src/lib/platform/toolCatalogue.ts`; platform clients should consume the shared catalogue and map icon keys to native components rather than maintaining their own tool lists.

Product metadata, platform identity, billing and Pro appearance live in separate domain files under `packages/config/data` and are exposed through `@ping-world/config`. `src/lib/config/premium.ts` is the web compatibility layer for tier resolution, flexible entitlements and limits. Platform implementations should read this shared configuration rather than duplicating plan prices or entitlement rules.

The shared core now owns quiz answer evaluation, weighted checkbox scoring, quiz draft validation, quiz piping/conditional evaluation, anonymous-message payload normalization and quiz response media path validation. Existing app imports are retained as compatibility adapters where needed. These modules are framework-independent and are intended for web, desktop and mobile consumers.

The web platform package owns browser-specific engines: media file classification, image codecs, DOM capture, audio processing and video processing. The media route presents one Editor entry point; the selected file is classified by the core router and only the matching image, audio or video editor is mounted. Profile-picture and business-card tools remain separate modes, not extra editor tabs.

DOM exports use the maintained `html2canvas-pro` fork through `packages/platform-web/src/domCapture.ts`, with bounded output dimensions, explicit MIME verification, cross-origin handling and AbortSignal propagation. This is the common capture path for profile-picture and business-card exports. Image-editor canvas exports remain on the image codec path so user-selected formats and alpha handling are preserved.

Audio and video editing are engine-backed rather than implemented as UI-only algorithms. Browser processing is deliberately bounded: audio analysis samples a capped number of frames and audio trimming exports PCM WAV; video export is a browser MediaRecorder workflow with file-size limits and cancellation. These are not yet substitutes for a native multitrack or frame-accurate desktop editing pipeline. A future desktop implementation can provide native processing behind the same domain contracts without changing the web UI.

Pro interface preferences are stored through the shared preferences contract. The current web implementation applies configured accent palettes and an initial compact style; richer layout-specific Pro arrangements remain incremental work and must not be represented as complete until implemented and tested on each platform.


## Shared tool registry, entitlements and media engines

- `packages/catalogue/src/index.ts` is the canonical tool registry. It carries tool identity, short and detailed descriptions, category, icon/accent, keywords, related-tool IDs, access requirements, execution mode and supported capabilities.
- `packages/config/data/product.json`, `identity.json`, `billing.json` and `appearance.json` are the canonical domain configuration files. Web surfaces derive pricing, entitlements and Pro appearance from this package rather than maintaining duplicate tier tables.
- `packages/platform-web/src/mediaLimits.ts` is the canonical web processing budget. Uploaders and editors should consume its constants rather than duplicating limits in components.
- Image export is a reusable platform-web engine. React components provide source images and editor state; the engine owns canvas validation, rendering, format selection and cleanup.
- Audio and video processing live in reusable platform-web engines. Browser entry points enforce file size, duration, decoded-sample and output-size budgets, cancellation and cleanup. Other tools such as file previewers can reuse these engines without embedding editor logic.
- The browser video engine currently provides bounded trim/export, not a full multi-track timeline. Desktop-grade processing should be implemented behind the same engine contract using a native Tauri media adapter when its binary/runtime dependencies are validated.
- Quiz validation, answer normalization, weighted checkbox scoring, answer deduplication and piping are framework-independent core functions. Builders and server response routes should consume these shared functions rather than copy scoring rules into UI components.
- AnonLink custom slugs and plan quotas are persisted and enforced at the database boundary. The route layer uses a service-role RPC for atomic inbox-capacity checks; raw IP addresses are not written to message records, while a one-way hash supports shared rate limiting.

- Web and desktop-renderer typography is self-hosted through Fontsource packages. Avoid build-time Google Fonts fetching so CI and deployments do not depend on third-party font response formats.

- Tool discovery/search is derived from the canonical catalogue. Keep sub-feature search entries only for real workflows that are not separate tools; do not copy a second list of tool titles, descriptions or keywords.
- Tool execution metadata references engine-owned constraints with `limitsSource`; the UI must not duplicate processing budgets in each tool's metadata.
- Pro appearance preferences are shared product configuration, gated by the Pro entitlement and applied through root-level design tokens and layout/density attributes.

- Public AnonLink board reads must filter on `is_approved = true` and retain only non-expiring or future-expiry messages. Recipient approval is an explicit moderation boundary; the public-board toggle is a separate account-level gate.
- Audio batch processing enforces a combined output-byte budget before allocating each additional WAV blob. Video speed changes must validate the adjusted output duration, not only the selected source range.

- Run shared core and platform-web tests through the root scripts (`npm run test:core`, `npm run test:platform-web`, or `npm test`); run `npm run typecheck` before builds.

- Quiz routing decisions should be implemented in packages/core and consumed by each platform through the same contract. API routes should validate ownership and persisted assessment state; do not trust client-provided branch history as authoritative.
- Repeated inbox reads and moderation mutations should use authenticated API routes. The browser may use local cache data as an offline fallback, but server-side APIs own database access and plan enforcement.
- Pro appearance options are part of the shared product/preferences contracts. Platform renderers apply navigation placement, visual effects and optional WebP background assets without coupling shared logic to DOM APIs.

- Custom AnonLink word filtering belongs in packages/core and is enforced before message persistence by the API. The UI may edit filter terms, but sender privacy and non-disclosure of private filter terms must remain intact.
- Quiz library fetches/counts and saves use authenticated APIs. HybridStorage can return local data immediately and refresh from APIs in the background; it should not perform recurring quiz table reads directly from the browser.
## Media and assessment engine refinements

- Keep media classification in packages/core and browser-specific decoding/rendering in packages/platform-web. The Media Studio should select the editor conditionally from the detected file type rather than adding a new top-level tab for every media type.
- Image editor transforms/export, DOM capture, audio processing and video trimming are engines, not React-owned algorithms. Other tools such as the file viewer should call these packages rather than copy their processing logic.
- DOM capture uses html2canvas-pro 2.7.0 for CSS Color 4 support. Before increasing export scale, enforce the pixel budget; image/font readiness waits must be bounded and cancellable.
- Browser video capture is resource-limited and cannot be treated as the full native desktop editing engine. Keep browser duration/output limits conservative and plan a native desktop adapter behind the same media contracts.
- Quiz flow validation and runtime route resolution must use matching normalization rules. The end and group route tokens and category names are case-insensitive; tests must cover validation and runtime parity.
- Keep pricing and entitlement rules in packages/config/data/billing.json, Pro appearance in packages/config/data/appearance.json, product metadata in product.json and platform identifiers in identity.json. Keep tool metadata in the typed catalogue; do not copy limits or prices into individual pages.
- Use authenticated APIs for recurring database reads, writes, moderation and quota enforcement. Local-first storage may return cached data immediately, but server routes own authorization, plan checks and database writes.
## Configuration domain boundaries

- Keep product metadata, platform identity, billing and Pro appearance in separate JSON files under `packages/config/data`.
- Expose typed domain modules under `packages/config/src`; aggregate them through `@ping-world/config` and offer explicit subpath exports for clients that only need one domain.
- Billing owns prices, limits, entitlements, comparison data and reusable feature benefit copy. Appearance owns Pro style/navigation/effect presets and its minimum entitlement tier.
- The tool catalogue remains the canonical source for tool titles, descriptions, keywords, icons, accents, access and execution metadata. Do not duplicate tool metadata into product or billing configuration.
- Presentation-only icon components and CSS classes stay in the renderer; content and pricing facts remain in shared config.
- Quiz builder grouping and ordering rules belong in `packages/core/src/quizBuilder.ts`; React components own state transitions and presentation only.
## Quiz builder composition

- Keep question/category ordering operations in `packages/core/src/quizBuilder.ts`; React owns UI state and confirmation/toast feedback only.
- Extract large dialogs and focused builder panels into their own components. When saving related question and quiz-level settings, use one functional state update to avoid overwriting a sibling update with a stale snapshot.
- Keep validation, flow analysis, runtime branch resolution and response submission path verification in sync. The server's verified attempt path is authoritative; submitted client paths are not.
## Shared draft persistence and quiz consistency
- Reusable editors should use `createSerializedWriteQueue` from `@ping-world/core` for asynchronous draft writes. It serializes persistence, skips stale queued snapshots, and allows the newest write to follow any already-running operation.
- Quiz category labels must be unique after case normalization because editor grouping and runtime branch matching must agree. Validation rejects casing-only duplicates.
- The quiz editor must be keyed by the active quiz ID so switching assessments cannot retain state from a previous editor instance.
- Authenticated quiz API calls send Supabase access tokens in the Authorization Bearer header. Do not add session tokens to request JSON bodies; retain temporary server-side body-token compatibility only for older clients.
## Quiz domain contracts
- Quiz domain types belong in `packages/contracts/src/quiz.ts`. UI components, storage adapters and route handlers should import these contracts rather than importing types from a Next.js page or route module.
- Keep route-level exports as temporary compatibility re-exports during migration. Runtime browser capabilities such as vibration belong in `packages/platform-web`, not inside route modules.
- Platform-specific consumers should depend on the shared contracts package explicitly and use its `./quiz` subpath when they need only assessment types.



## Live room architecture

- Live rooms are versioned aggregates. Host commands carry an expected revision and an idempotency key; persistence must enforce a unique (room_id, idempotency_key) constraint and apply the edit, room revision and event sequence atomically.
- The host workspace is a privileged projection containing room settings, feature controls and pending participant requests. Participant workspaces receive a separate allowlisted projection containing only participant-safe question data and enabled capabilities.
- Hosts can correct questions, append new questions and change settings/features while a room is active. Appended questions are added after the existing sequence so participant progress is not silently reordered. Removing active or revealed questions is disallowed.
- Editing an active or revealed question requires an explicit impact policy: reopen and clear affected answers, regrade saved answers, or preserve existing answers. The persistence/scoring layer must complete any requested reset/regrade before publishing a new leaderboard.
- Chat is represented by a vendor-neutral LiveQuizChatPort and sanitized message contract. It remains disabled until a separately secured chat transport, moderation, rate limits and retention policy are implemented.
- Audio is a separate optional room capability. Future implementation should use WebRTC with a managed SFU or self-hosted SFU; never route audio payloads through database rows or Realtime Broadcast.
- Feature requests are participant-originated records. Only the host can approve/deny; participants can withdraw only their own pending requests. The host's feature toggle is the authority.
- The shared ranking library is domain-neutral and supports multiple criteria, stable ordering, numeric tolerance buckets, null placement, pagination and dense/competition/ordinal tie policies. Dense ranking is the default (1, 1, 2); Quiz uses it unless a room explicitly selects another policy.

- Keep content revisions, settings revisions and individual question revisions separate. Host APIs must validate all expected revisions and idempotency keys in the same transaction as the edit.
- Host edit reducers receive capabilities derived by the server from the authenticated host and room settings. They also receive the server's installed-feature allowlist; a host cannot enable chat/audio merely by changing a flag before the corresponding adapter exists.
- Participant feature requests are idempotent and rate-limited per participant. Approval must verify feature availability before enabling it; request creation never enables a capability.
- The generic ranking primitive is exported as the `@ping-world/core/ranking` subpath. It is dependency-free and suitable for extraction into a separately publishable package later; do not couple its criteria or grouping model to Quiz response shapes.


## Quiz question groups and index mapping

- Question identity is stable by question ID; persisted array position, rendered/taking position and group position are separate concepts.
- The shared quiz builder index maps each question ID to its canonical source index and contiguous display index, and maps display positions back to source positions. Consumers must not use a display index as a persisted question index.
- A category/group is an ordered unit. Questions retain their relative order within a group; moving a group moves the whole unit. Ungrouped questions remain individual ordered units.
- Branch targets continue to resolve by stable question ID or category, never by a transient display index. Live-room sequencing must use the same normalized ordered projection for every participant.


## Generic index mapping engine

- `packages/core/src/indexMapping.ts` provides a framework-independent, reusable mapping engine for collections whose canonical source order differs from grouped/display order. It maps stable item keys, source indices, display indices and group metadata in both directions.
- Group members are projected contiguously while preserving member order; standalone items remain individual units. Group movement is provided by `moveIndexGroup` and does not mutate the input collection.
- Mapping lookups use `Map` to safely support arbitrary keys. Duplicate stable item keys and invalid key types are rejected. Consumers rebuild mappings after inserts, removals, regrouping or ordering changes; they must not use display indices as durable identity.
- The engine is exported from `@ping-world/core/index-mapping` and the root core entry point. Quiz-specific grouped question indexing is now an adapter over this generic engine, rather than a separate mapping implementation.
- Developer usage and API semantics are documented in `docs/developer/index-mapping-engine.md`.

## Live quiz preparation and grouped sequencing


## Live quiz preparation and grouped sequencing

- `packages/core/src/liveQuizPreparation.ts` provides a shared host-side preparation engine. It rejects branched quizzes because all participants in a live room must follow one deterministic question sequence.
- Preparation creates a non-mutating snapshot with stable source/display index maps, contiguous group projections, group boundaries and ordered question IDs. It preserves the source question objects and their answer/evaluation fields for host-side use.
- The prepared snapshot is privileged data: the complete snapshot must never be returned to participant clients before the relevant answer reveal. Participant snapshots must project only safe question content and omit answer keys, scoring secrets and host controls.
- Normal Quiz taking now normalizes grouped questions through the same quiz index adapter and restores an in-progress cursor by stable question ID rather than a stale numeric index. Branch targets and answers remain keyed by question ID.
- The dedicated Live Room workspace and persistent room APIs remain separate implementation tasks; preparation alone does not create or host a multiplayer session.

- The dedicated Quiz Live setup workspace is routed separately at `/quiz/live`. Eligible saved, synchronized, non-branched assessments can open it; branched quizzes are excluded from the Go Live action. The workspace verifies the signed-in owner, prepares the shared question/group order and exposes the initial session configuration. It deliberately does not create a room until persistent server-side room storage, host authorization and private realtime transport are ready.

- The generic index mapping engine is maintained as the independent `packages/index-mapping` package (`@ping-world/index-mapping`), with no framework or platform dependencies. `packages/core` retains a compatibility facade so Quiz and existing Ping World consumers can adopt it incrementally. The package remains unpublished/private until its release, licensing and independent build checks are completed.

- `packages/core/src/liveQuizParticipation.ts` adds a pure server-side participation engine for bounded, idempotent answer submission, answer revision policy, reveal-gated seen acknowledgements and active-participant progress counts. APIs must derive participant identity and time from verified server context; browser-supplied IDs, score or timestamps are not trusted.

- `liveQuizPolicies.ts` now also exposes a phase-aware automation decision (`reveal`, `advance` or no action) that composes the configured answer-reveal and next-question policies. It is only a decision helper; the server must lock the room, verify the expected sequence and commit the state transition before broadcasting.

- The live runtime now has explicit early-finish and cancellation transitions. Both advance the monotonic sequence, clear active deadlines and keep cancellation from revealing the current answer. API authorization and transactional persistence remain outside the pure runtime.

- Live answer grading composes the shared `quizEvaluation` engine, including weighted checkbox scoring and an explicit ungraded/manual-review result when a usable answer key is absent. The caller supplies a server-decoded answer key from the private host snapshot; grading output and keys are never included in participant projections before reveal.

- `liveQuizProjection.ts` is the explicit privacy boundary between the privileged host snapshot and participant question/reveal views. The question projector copies only visible question content and visible options, stripping answer keys, explanations, branch routes, hidden options and scoring metadata. A separate answer-reveal projector refuses to emit answer data unless the room phase is `reveal`.

- The live-edit reducer now treats `currentQuestionId` as the stable cursor identity and `currentQuestionIndex` as its current grouped display position. Every add/update/remove rebuilds the generic index mapping and reconciles the numeric cursor by ID, so changing a question's group or changing group size cannot silently move the host to a different question.

- `createLiveQuizEditableState` initializes revisioned question records and sets the first active question by stable ID in grouped display order. The live edit reducer uses the same mapping when evaluating active/completed/future restrictions and after category changes.

- Live-room preparation deep-copies the JSON-backed question data into its host snapshot so later edits to the live copy cannot mutate the original saved quiz. Non-serializable question data is rejected rather than silently producing a partial snapshot.

- The live room runtime also carries `currentQuestionId` alongside the current display index. `reconcileLiveQuizQuestionOrder` maps the active stable ID into a newly grouped order, increments the room sequence and refuses an edit that removes the active question. Timer deadlines remain unchanged during an order-only reconciliation.

- Initial live room configuration now accepts a server-supplied `availableFeatures` capability set and rejects enabling chat/audio (or any other unavailable adapter). The host's settings payload cannot declare its own installed capabilities. Defaults keep chat and audio off until real transports are installed.

- The shared contracts now distinguish room creation/join requests, answer/seen commands, host snapshots and participant snapshots. Host snapshots may contain privileged answer keys; participant snapshots carry only the current safe question and an answer reveal that is null until the room enters reveal. Participant identity is derived by the server and is not accepted from answer request bodies.

- Participant reactions remain disabled in the resolved default room configuration and the setup UI until a private, authorized realtime reaction adapter is actually installed. The policy/rate-limit helper alone is not treated as a production capability. Chat and audio are likewise unavailable by default.

- Live quiz scoring now delegates to the same `calculateQuizScore` path used by normal Quiz, preserving custom option weights, weighted checkbox partial credit, upload marks and optional server-resolved piped input. The live API must decode answer keys only on the server and keep grades private until reveal.
- Normal quiz taking and live-room preparation both consume the generic index-mapping projection, so grouped questions are contiguous and maintain their within-group order. Group moves operate on stable group keys; consumers rebuild mappings after group size changes and restore the active question by stable ID, never by a stale display index.

- Quiz now persists `questionGroupOrder` as stable metadata. The builder updates it when groups move; normal quiz taking and live-room preparation pass it to the mapping engine so deleting a group's first question cannot silently reorder the remaining groups. Explicit group ordering changes only group slots, preserving standalone item positions.


## Quiz attempt sequence integrity

- The client may submit a randomized question order only when the saved assessment enables question randomization. The server still requires a complete permutation of the server-owned question IDs, exactly once each.
- Grouped questions must remain contiguous and follow the persisted questionGroupOrder stored inside the quiz settings JSON. When randomization is disabled, the server also verifies the exact canonical sequence generated from source order, group units and standalone positions.
- The sequence validator lives in packages/core/src/quizAttempts.ts so future assessment clients can reuse the same contract without duplicating route-specific rules.
- Final branch scoring derives question definitions and logic-question exclusions from the immutable per-attempt snapshots, not a subsequently edited quiz row.
- Attempt creation is capped at 500 questions and requires a complete, unique server-known sequence. Subsequent recovery/progress saves must match the stored sequence exactly; question order is immutable after start.
- The generic mapping engine is maintained as the independently buildable @ping-world/index-mapping package. Its package tarball is tested in CI, but it is not published until the license and npm-scope release decisions are made.


## Reusable navigation and security infrastructure

- `@ping-world/navigo` is the shared navigation library. Its framework-independent engine owns URL normalization, route matching, navigation policy, redirects, bounded history, cancellation and lifecycle. Browser, server and host-router integrations remain explicit adapters. Client-side route guards are usability controls, never substitutes for server authorization.
- `@ping-world/security` is a domain-neutral security runtime. It coordinates signal adapters, ordered policy rules, bounded event history, cancellation and lifecycle. It contains no quiz-specific assumptions and imports no browser, React, Next.js, Tauri or React Native APIs.
- Security adapters belong with the platform integration that can truthfully observe a capability. A web adapter must not claim native screenshot prevention; a native adapter must report only capabilities actually implemented and supported by that OS/version.
- Product-specific policies belong with the consuming domain. Quiz integrity, file handling, account/session protection, media restrictions and workflow controls may all reuse the security runtime without importing one another.
- Signals are evidence, not verdicts. A consuming product chooses the response policy, provides user notice and accommodation, and performs trusted enforcement on the server or native boundary. Client-only signals cannot establish tamper-proof proof of user behavior.
- Create one security engine per independently managed session or runtime. Avoid mutable process-wide singletons, pass secrets through event metadata, or retain unbounded signal histories.


## Shared application context and account isolation — architectural decision

The cross-platform context engine is feasible, with an important boundary: share the state model and domain store, not a single live React Context instance across separate applications or processes.

- Keep the canonical context/store engine framework-neutral in shared TypeScript. It owns typed namespaces, schema/version metadata, scoped transactions, subscriptions, selectors, middleware/events and deterministic disposal.
- React Context may provide the store instance and stable dependencies to a renderer. React and React Native bindings subscribe to narrow slices through supported external-store APIs; avoid one giant context value that rerenders the entire application.
- Suggested namespaces include `auth`, `quiz`, `anon`, `settings`, `composer`, `media`, `billing` and `tools`. These are typed projections over one scoped store, not permission bypasses or independent duplicated copies.
- Browser/server state must be created per request or per authenticated session. Never put mutable user state in a process-global singleton during SSR.
- Local persistence and caches must be keyed by account identity and schema version. Account switching/sign-out cancels in-flight work, clears scoped in-memory state, releases file/media handles and prevents stale asynchronous writes from repopulating a previous account's context.
- Keep large files and secrets outside the context store. Store opaque handles and metadata; binary payloads remain in bounded platform file/media pipelines.
- Server APIs and data access remain authoritative for ownership, authorization, entitlements and sensitive mutations. A client namespace such as `.billing` is a read model, not an authorization source.

The proof of concept must validate hydration, selector stability, transaction rollback, cross-platform parity, request isolation, account switching and cleanup before existing feature contexts are migrated.

## Entitlement, offline and integrity boundaries

- Pricing, subscription state, tool gates, quotas and protected operations are server-authoritative. Client configuration is for display and optimistic interaction only.
- Offline clients may use a minimal signed, account-bound entitlement snapshot with an explicit expiry and bounded offline policy. A local wall clock or local end-time marker is not a trusted source of truth; reconcile with the server when online.
- Code signing, signed configuration and integrity manifests can detect some tampering in desktop/mobile packages. Obfuscation is only a deterrent: code and configuration shipped to a user's device cannot be made impossible to inspect, copy or modify.
- Company/provider sign-in establishes control of an identity provider account; it does not establish employment or official affiliation. Public verification badges require a separate evidence, review, revocation and appeal process.
- Email existence checks must not create an account-enumeration oracle. Use provider verification and generic responses; do not promise reliable mailbox existence checks before verification.

## Shared animation and interaction contracts

Animation and interaction engines belong behind platform-neutral contracts, but rendering and native event sources remain adapters. Shared definitions should describe motion intent, timing, cancellation, reduced-motion behavior and lifecycle; web may use browser animation primitives while mobile/desktop can map to native or WebView capabilities. Scroll, touch, pointer, movement, visibility, focus and orientation probes must be capability-gated, cleaned up and never become invasive device fingerprinting. Every gesture-only action needs an accessible non-gesture alternative.


### Context store proof of concept — implemented 2 January 2027

The first framework-neutral implementation is available in `packages/core/src/contextStore.ts` and exported from `@ping-world/core` and `@ping-world/core/context-store`.

- `ScopedContextStore<T>` is instantiated with an explicit scope ID; callers create a separate instance for each account/guest scope and must not share mutable instances between SSR requests.
- Namespaces expose stable snapshots and narrow subscriptions; multi-namespace synchronous transactions publish one committed snapshot and one version increment.
- Failed synchronous transactions do not publish partial changes. Disposal clears state and subscriptions and rejects subsequent writes.
- `createAccountScopeId` and `createScopedStorageKey` provide consistent account-scoped identity and persistence-key conventions.
- This is a framework-neutral engine only. It does not yet include schema migration/version registries, middleware, React hooks, React Native bindings, SSR provider integration, or automatic migration of existing feature stores.
- Composer's local base draft and privacy-acceptance flag now use account-scoped browser keys. Its provider is keyed by account scope, so switching users remounts the reducer and does not briefly render the previous account's in-memory Composer state. Legacy unscoped Composer keys are not read because their original owner is unknown.
- Composer's reducer is still a separate React context at this stage; migration into the shared store is explicitly pending. The current Composer state contains browser File references, so its media handles must be separated from serializable context/persistence data before a complete migration.
