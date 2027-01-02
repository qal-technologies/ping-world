# What's Remaining — Part 3: Product Foundations, Accounts, Security & Tool Expansion

**Last reconciled:** 2 January 2027  
**Parent index:** [What's Remaining](./WHATS_REMAINING.md)  
**Previous continuation:** [Part 2 — First-party core ownership](./WHATS_REMAINING_02.md)

This continuation preserves the user's 85-point checklist from 2 January 2027. Items are grouped by dependency and delivery order, not discarded or treated as completed. Existing implementation is acknowledged only where verified in the architecture/status documents. Every checkbox remains open until code, tests, security review and documentation prove completion.

## Delivery order

1. **Shared foundations:** account-scoped data isolation, unified context/store, platform capability contracts, server-side authorization, design/config source of truth, typed tool-to-tool exchange, accessibility and loading/feedback contracts.
2. **Runtime and UI foundations:** animation/interaction engine, branded loaders/icons, typography and palette integration, camera/file capability adapters, offline/service-worker and media/export reliability.
3. **Identity and commerce:** OAuth/phone identity linking, account verification, server-owned plans/entitlements, subscriptions, payments/history, expiry/grace/notifications, store and token-ready ledger architecture.
4. **Tool completion and expansion:** QR, Color Palette, media/audio/music, assessment rename/resume/analytics, binary and language inspection, occurrence/analytics engines, custom players and sound.
5. **Platform/product surfaces:** developer operations dashboard, blog, seasonal presentation, documentation and legal pages after actual data flows and controls have been audited.

Do not implement all of these in one broad rewrite. Work one foundational feature at a time, then unlock dependent features.

---

## 1. Design system, typography and brand identity

- [ ] Add Pro typography customization with curated font families/groups, font pairing and controlled colour customization. Keep current spacing, line-height and layout rhythm stable; avoid fonts that distort the existing interface.
- [ ] Root typography in shared CSS/design tokens and font metadata so web and desktop can use local font assets, with platform-appropriate native font mappings on mobile.
- [ ] Preserve the original logo treatment on Classic/default purple profiles. Do not tint or desaturate the purple logo when the active theme is Classic/default purple; retain the previous controlled colour treatments for other profiles.
- [ ] Expand the mutable Ping World colour library so profiles, semantic roles, contrast calculations, components and exports share one authoritative palette model.
- [ ] Add further colour profiles and premium-gated palettes only through server-validated entitlements; preserve accessible foreground selection and user contrast overrides.
- [ ] Build a first-party Ping World icon engine and icon family from original vector primitives. Define a coherent visual grammar (distinctive silhouettes, intentional gaps, controlled curves, stroke/filled variants and optical alignment) rather than copying generic icon libraries.
- [ ] Add icon design tokens, grid/geometry rules, semantic names, size/weight variants, accessibility labels and platform renderers; validate every icon at small sizes, high contrast, light/dark profiles and pixel-density variants.
- [ ] Replace existing icon usage incrementally only after coverage, consistency and rendering tests pass; retain third-party icons only as documented fallbacks during migration.
- [ ] Audit colour contrast, focus, hover, pressed, disabled, selected, validation, loading and status states across every profile and platform.
- [ ] Keep the liquid-glass/iOS-inspired visual language restrained and functional; avoid nested cards, redundant wrappers, excessive padding, compressed inner content and decorative AI-looking UI.
- [ ] Audit modal, sheet and overlay stacking/backdrops so overlays dim or blur the intended background without accidentally covering their own content, controls or focus targets.
- [ ] Add a reusable compact layout/wrapping/overflow system; use flex-wrap and responsive overflow rules where they improve usable space.
- [ ] Refactor custom controls and shared UI with compact spacing, grouped/wrappable Select options, correct selected-value titles, sensible pointer behavior and no redundant wrapper/card nesting.
- [ ] Move Pro settings behind a single clear enable/disable control and contextual disclosure. Avoid duplicated settings; reconcile Pro state and remove gated UI/state cleanly when entitlement ends.
- [ ] Make settings/theme/UI transitions atomic or staged so components do not flash stale settings or abruptly inject new styles.
- [ ] Make tool and page headings, descriptions, metadata and element hierarchy consistent with the actual active tool/type and task.
- [ ] Make configuration the canonical source for UI labels, descriptions, tool behavior metadata and display values; remove duplicated hard-coded configuration after compatibility tests.
- [ ] Ensure parameterized and discriminated data types always drive the active label, selection trigger, controls, preview, persistence and output; never display a stale title from another type.

## 2. Shared context, account isolation and data lifecycle

- [x] Extract IndexedDB cache primitives from the HybridStorage facade into `src/lib/storage-cache.ts`, keeping owner identity explicit at call sites.
- [x] Add a framework-neutral owner-generation contract in `packages/core/src/storageOwner.ts`; invalidate stale operations across account switches, including A→B→A.
- [x] Make offline response, attempt-quit and quiz-delete queue keys owner-scoped; add tests for owner separation and identifier encoding.
- [x] Guard remote sync/push, pending queue flushes, quiz attempt/response drafts, response counts, deletes and scoped cache cleanup with captured owner generations and matching auth-session identity.
- [x] Move quiz completion markers from unscoped localStorage keys to owner-scoped HybridStorage values.
- [ ] Add end-to-end IndexedDB tests for concurrent account switches, stale writes, sign-out, guest transitions and cross-tab auth changes.
- [ ] Finish auditing legacy localStorage/sessionStorage keys and all direct storage consumers; document any unscoped legacy data that cannot safely be migrated.

- [ ] Audit every local, remote, cached, persisted, temporary and in-memory data store, including Composer's separate context, and map ownership, lifetime, account scope and cleanup behavior.
- [x] Scope Composer's locally persisted base draft and privacy-acceptance flag by the active account; remount the Composer reducer provider on account changes and do not load legacy unscoped keys whose original owner cannot be identified.
- [ ] Migrate Composer's reducer state into the canonical account-scoped context store after media/file references and persistence boundaries have been separated safely.
- [ ] Design one typed, account-scoped application context with categorized namespaces such as `.auth`, `.quiz`, `.anon`, `.settings`, `.composer`, `.media`, `.billing` and `.tools`.
- [ ] Remove redundant duplicated context/state only after migration and compatibility tests; keep one canonical source per datum and derive read models rather than copying the same data into multiple feature stores.
- [ ] Ensure two or more accounts can use the same device without cache, file, preference, draft, composer, assessment or session data leaking or colliding.
- [ ] Partition local persistence and caches by stable account identity and schema version. On sign-out/account switch, cancel jobs, close handles, clear scoped memory, revoke object URLs and prevent late async writes from restoring the previous account's data.
- [ ] Define explicit data ownership and lifecycle policies for anonymous users, signed-in users, shared/public content and device-local content.
- [ ] Add scoped cleanup, storage usage reporting, quota management, orphan detection and user-controlled local-data cleanup.
- [ ] Keep secrets, provider credentials, service-role keys and authoritative entitlements out of browser/native bundles and ordinary local storage.
- [ ] Add multi-account/device-switch regression tests, including concurrent requests, offline edits, delayed responses, cache hydration and app restart.

## 3. Cross-platform context engine feasibility and implementation

- [x] Build a proof of concept for a framework-neutral context/store engine in shared TypeScript (`packages/core/src/contextStore.ts`); validate with account-scope, namespace, transaction and lifecycle tests.
- [ ] Use typed namespaces, selectors, subscriptions, scoped transactions, schema versions, middleware/events and deterministic cleanup; avoid a monolithic mutable object that causes every screen to rerender.
- [ ] Provide thin React and React Native bindings/adapters. Both clients may share React integration patterns, but domain state and contracts must remain independent of React.
- [x] Evaluate React Context versus an external store. Decision: use Context for dependency injection/provider boundaries and a selector-capable external store for frequently changing shared state.
- [ ] Use React's supported external-store subscription mechanism where appropriate; verify concurrent rendering and server/client snapshot behavior.
- [ ] Keep SSR request state isolated per request. Never use a process-global mutable user store on the server.
- [ ] Provide categorized read/write APIs (for example `.quiz`, `.auth`, `.composer`) with permissions and ownership checks; namespace access must not bypass server authorization.
- [ ] Add tests for isolation, selector stability, transaction rollback, subscription cleanup, serialization, hydration, migrations and cross-platform parity.
- [x] **Feasibility decision:** proceed with a framework-neutral store plus React bindings; do not attempt to share one live React Context instance between separate web, desktop and native app processes. The proof of concept is in place; platform bindings and migration remain open.

## 4. Platform capability, animation and interaction engines

- [ ] Create a shared animation engine contract for declarative motion, transitions, timelines, cancellation, reduced-motion handling and lifecycle cleanup.
- [ ] Add web, desktop and mobile animation adapters; choose native/platform-specific renderers rather than forcing browser animation APIs into React Native.
- [ ] Centralize motion tokens, durations, easing, spring presets, interruption behavior and performance budgets.
- [ ] Add platform-based interaction components/adapters for scroll, touch, pointer, movement, focus, visibility, resize, orientation and event-driven detection.
- [ ] Keep motion/gesture features capability-gated, permission-aware and disabled or simplified when unsupported, reduced motion is requested or device performance is constrained.
- [ ] Ensure every drag/gesture interaction has an accessible non-drag alternative and keyboard/touch/pointer parity where appropriate.
- [ ] Add lifecycle cleanup, event de-duplication, passive listener decisions, pointer capture/release and cancellation tests.
- [ ] Add device/runtime capability probes for camera, file access, codecs, workers, storage, animation, haptics and other tool requirements without invasive fingerprinting.
- [ ] Map each tool to required/optional capabilities and per-platform implementation/version ranges; only show or enable tools that have a validated implementation or an honest unavailable state.
- [ ] Integrate all route changes and tool surfaces through Navigo; complete the existing package's consumer, adapter, lifecycle, SSR and browser E2E gates before declaring the navigation foundation finished.

## 5. Accessibility and branded feedback

- [ ] Perform a complete WCAG 2.2 AA audit across all routes and interactive workflows; record exceptions and remediation evidence.
- [ ] Verify semantic structure, accessible names, labels, descriptions, landmarks, headings, keyboard navigation, focus order, focus visibility and focus not obscured by sticky UI/modals.
- [ ] Verify text resizing/spacing, screen-reader announcements, contrast, colour-independent status cues, reduced motion, zoom/reflow, touch target sizing and non-drag alternatives.
- [ ] Test web with keyboard and assistive technology, and mobile/desktop with platform accessibility tools and physical devices.
- [ ] Create branded Ping World loading indicators: page, section, inline, button, media, upload, export, route transition and background-task variants.
- [ ] Make loaders dynamic, responsive, accessible, cancellable where applicable and respectful of reduced-motion settings; never use a loader when a truthful static status is better.
- [ ] Define common tool-state contracts for loading, empty, success, warning, error, retry, offline, permission-denied and unsupported states.
- [ ] Provide contextual tool-specific loaders (e.g. media, audio, QR, document) without creating a separate inconsistent loading system for every page.
- [ ] Build the internal Ping World toast/feedback system with stack management, responsive placement and distinct `.ping()` low-attention updates, normal toasts and notification-level feedback.
- [ ] Add optional themed sound and haptics for login, welcome, logout, copy, export, subscription and purchase events; opt-in, gesture/platform gated and disabled or silent when unsupported.
- [ ] Make time, file size, duration, progress and other feedback human-readable, consistently rounded and accessible; do not hide exact values where precision matters.

## 6. Media, camera, file access and inter-tool exchange

- [ ] Add camera capture and upload through explicit platform capability adapters, requesting permission only when the user starts a camera-dependent action.
- [ ] Support camera denial, unavailable hardware, interrupted streams, capture cancellation, orientation and secure cleanup; preserve file-picker/upload fallback.
- [ ] Define a shared typed tool-to-tool handoff contract with source, target, media/document references, transformations, provenance, permission, ownership and lifecycle.
- [ ] Implement supported cross-tool workflows, including sending edited media to Composer, editing media from Composer, and passing PDFs/documents between relevant tools without unnecessary export/re-upload.
- [ ] Keep local files local by default; cross-tool handoff should use scoped opaque handles/references and avoid copying large binary payloads through global context.
- [ ] Add explicit user confirmation when a workflow changes processing location, uploads data or shares content with another account/service.
- [ ] Allow editing individual images and supported PDF/document content during workflows while preserving original source and undo/recovery state.
- [ ] Add file/media queue, cache and export lifecycle policies, bounded concurrency, cancellation, cleanup, progress and retry.
- [ ] Add file-size estimation and export optimization for images, audio, video and documents; avoid re-encoding unchanged media and preserve alpha, colour profiles and metadata intentionally.
- [ ] Add multi-selection and multiple active editing sessions on desktop and mobile with independent per-item state and session recovery.
- [ ] Add a media palette/library that detects actual file type/signature, opens the correct editor and restores each item's edits, history and export settings.
- [ ] Expand background-image editing with blur, saturation, sepia and other non-destructive adjustments.
- [ ] Rename the media "Profile Pics" tab to "Art" and add music artwork/album-cover editing capabilities.

## 7. Authentication, identity and account trust

- [ ] Add optional Google, Apple and other approved OAuth identity providers with secure callback, state/nonce validation, redirect allowlists and platform-specific configuration.
- [ ] Add optional mobile-number linking and verification; keep it separate from the primary account identity unless the user explicitly chooses phone-based authentication.
- [ ] Add safe account identity linking/unlinking with recent reauthentication, duplicate-account handling and recovery protection.
- [ ] Add account email/phone verification and clear pending/verified states; do not create a fully trusted profile from an unverified address.
- [ ] Evaluate email availability without exposing an account-enumeration endpoint. Prefer provider-supported signup responses and verification; do not promise reliable pre-registration mailbox existence checks.
- [ ] Prevent stale or orphaned authenticated identities through explicit signup, verification, cancellation, linking and cleanup workflows.
- [ ] Add a Ping World verification programme for public creators/profiles/quizzes, with documented evidence, review, revocation, appeals and audit history.
- [ ] Distinguish provider identity verification from employment/company affiliation. A Google/Apple login or matching display name is not proof of affiliation with that company.
- [ ] Add brand impersonation and scam-risk review for claimed affiliations, display-name changes and registration signals, with human review for ambiguous cases and appeal paths.
- [ ] Never use automated name matching alone to issue a company or verified badge; avoid collecting excessive identity documents and define retention/deletion controls.
- [ ] Add optional quiz creator attribution and display name with privacy controls, moderation and verified status only where legitimately established.

## 8. Plans, pricing, payments, subscriptions and store

- [ ] Audit existing `packages/config/data/billing.json` and all current premium checks; consolidate pricing, feature gates, limits and plan metadata into one versioned policy model.
- [ ] Define flexible grouped plans by user needs/tool families (e.g. Creator, Musician, Writer, Developer, Business, Security) based on actual catalogue capabilities; names and group membership remain configurable.
- [ ] Add server-owned tier/entitlement evaluation for every protected action, export, API, tool and premium appearance; client checks are presentation only.
- [ ] Add pricing and tier restrictions consistently across web, desktop and mobile, with platform-specific purchase availability and honest unsupported states.
- [ ] Add catalogue/search filtering by authentication state, tier and per-platform readiness so unavailable or gated tools are hidden or explained consistently without exposing protected data.
- [ ] Add subscription and payment history, receipts/reference records, current status, renewals, cancellation, refunds, failed payments and entitlement changes.
- [ ] Add a secure purchase/checkout integration and webhook reconciliation with idempotency, signature verification, audit trail and duplicate/out-of-order event handling.
- [ ] Add subscription lifecycle states: trial if offered, active, renewal pending, grace, past due, expired, cancelled, refunded, revoked and disputed.
- [ ] Add one-day post-expiry grace period as a clearly defined policy; calculate the server-authoritative effective expiry and make the UI disclose the grace window.
- [ ] Add subscription reminders: begin at least one week before monthly expiry and one month before yearly expiry; support in-app notification and email where consent and deliverability permit.
- [ ] Add local/offline entitlement snapshots with server signatures, issue/expiry times, account binding, policy version and bounded offline grace. Local end-time markers are fallback UX only, not authoritative proof.
- [ ] Persist only appropriate non-secret preferences and resumable metadata in account-scoped app metadata/local storage; resolve current tier and entitlement before restoring or rendering gated settings, tools or sessions.
- [ ] Reconcile entitlements on reconnect, reject rollback/replay where possible, revoke compromised sessions and ensure refunds/chargebacks update access.
- [ ] Implement subscription cleanup, retention and purging with auditability and legal/accounting retention exceptions; never delete records merely because the user is offline.
- [ ] Prepare architecture for later multi-month subscription terms without exposing an unfinished purchase option.
- [ ] Create a store page for account-owned purchases, inventory, receipts and transfer rules; prevent cross-account access and duplicate redemption.
- [ ] Design a future Ping World token/credit ledger as a separate append-only, server-authoritative double-entry-style ledger with idempotent grants/spends, balance reconciliation, anti-replay and audit. Do not expose transferable/purchasable tokens until legal, payment, fraud and age-related obligations are reviewed.
- [ ] Add purchase/plan confirmation, failure, renewal and refund feedback, with accessible branded sound/toast/notification integrations where enabled.

## 9. Server-side security, local integrity and privacy

- [ ] Complete a threat model for web, desktop, mobile, APIs, storage, account switching, local caches, uploads, exports, identity, billing, realtime and developer operations.
- [ ] Tighten SSR, server actions, route handlers, API authorization, session validation, CSRF/origin policy, rate limits, headers, secrets and data-access boundaries.
- [ ] Put privileged data access behind a server-side data access layer; validate and authorize every request independently, including Server Actions and background jobs.
- [ ] Add input validation, output encoding, HTML/Markdown sanitization, file signature checks, SQL/command injection prevention, URL allowlists and spreadsheet/formula injection protections where relevant.
- [ ] Add abuse prevention, API quotas, bot/rate controls, idempotency, audit logs and safe error handling without leaking internal stack traces or sensitive data.
- [ ] Add account-scoped local database/storage namespaces and encrypted storage for sensitive data where platform support justifies it.
- [ ] Evaluate code signing, signed configuration, integrity manifests and tamper detection for desktop/mobile local assets. Treat obfuscation as deterrence only: shipped client code/config cannot be made impossible to copy or modify.
- [ ] Keep security-critical policy, price, subscription status and sensitive configuration server-side; cache only signed, minimal, time-bounded policy snapshots needed for offline behavior.
- [ ] Do not rely on DOM refs, hidden text, obfuscation or client-side rendering tricks to protect sensitive data. Return only authorized data from the server; treat client inspection and copied assets as expected capabilities.
- [ ] Define retention periods, deletion workflows, backup expiry, export/access rights, data portability, consent and incident response for each data category.
- [ ] Add security tests for account isolation, IDOR, privilege escalation, injection, session fixation, replay, webhook forgery, rate-limit bypass, unsafe upload and local cache leakage.
- [ ] Ensure no local expiry/config mechanism is described as foolproof; document the residual risks of offline operation and compromised devices.

## 10. Tool-specific improvements and new tools

### QR Code
- [ ] Audit the QR page against current QR design tools and user needs; expand supported payload types, logo/image overlay, styling, eye/module shapes, colours, frames, error correction, quiet-zone and export controls.
- [ ] Validate scan reliability after customization, logo size/contrast and error correction; offer preview and scan-test guidance before export.
- [ ] Keep QR payload validation and privacy-safe generation in shared core; never silently send payload content to a remote service.

### Color Palette
- [ ] Audit and properly integrate the Color Palette tool with the shared `@ping-world/pw-color` engine.
- [ ] Add palette generation, editing, semantic role mapping, contrast preview, export/import and theme application without a second palette source of truth.
- [ ] Gate additional premium profiles through the server entitlement model and preserve accessibility fallbacks.

### Binary, character and language inspection
- [ ] Build a developer/user tool to inspect binary data and ambiguous/confusable characters (including visually similar glyphs) with code-point and encoding information.
- [ ] Add safe hex/binary/text views, byte offsets, Unicode normalization/confusable warnings, encoding detection and error-code lookup/interpretation.
- [ ] Build a language identification engine that can classify supported programming languages, human languages, markup, data formats and common computer/system codes with confidence and explainable evidence.
- [ ] Keep language vocabularies/rules modular and expandable; do not claim certainty when sample size is too small or ambiguous.

### Assessment / Quiz
- [ ] Add optional quiz creator name/attribution and a verified creator badge only when verification is valid and public display is allowed.
- [ ] Rename the public `/quiz` experience to `/assessment` (canonical route spelling), with `/assessment/quiz` and `/assessment/survey` builder modes.
- [ ] Preserve backward compatibility: old `/quiz` URLs must route/redirect safely, and all internal links, metadata, catalogue entries, search, docs and navigation must use the canonical route.
- [ ] Support assessment search/query parameters for quiz and survey types without allowing query values to override server policy.
- [ ] Add restorable/continuable assessment attempts. Store the attempt ID and necessary progress linkage rather than duplicating the entire quiz definition in the user's record.
- [ ] Stamp attempts with creation/update/deadline and state; show unfinished/paused attempts in a dedicated, understandable category with clear resume/expiry actions.
- [ ] On leave/navigation, offer save-and-leave or discard with clear consequences; use Navigo for return navigation and a validated one-time attempt marker for unauthenticated return flows.
- [ ] For authenticated users, persist the attempt through the authorized attempt API; validate ownership, attempt ID and snapshot version on every resume.
- [ ] Clean expired attempts deterministically, notify users before deadlines where appropriate and prevent stale markers from attaching an attempt to the wrong account.
- [ ] Improve assessment analytics, scoring/ranking, cohort analysis and auditability using shared validated calculation/statistics engines.
- [ ] Hide advanced flow-analysis UI behind a clear disclosure/action; only render it when requested or needed.
- [ ] Build information-assessment question types with prompt, context/note, response controls, optional auto-next, explicit next/complete and logical branching.
- [ ] Keep question type, active mode and serialized values aligned throughout labels, controls, preview, storage, export and server validation.

### Music, audio and visual media
- [ ] Separate the Audio Editor from the Synthesizer; audit and complete missing audio engine capabilities such as note toning and editing operations.
- [ ] Add an independent music workspace at `/music` for album art, synthesizer, audio editor and visualizer; do not duplicate the same tool implementations.
- [ ] Rename media Profile Pics to Art and connect album-art creation/editing with the dedicated music workspace.
- [ ] Add lyrics writing and timestamp-to-audio lyric mapping, with import/export and explicit ownership/source attribution.
- [ ] Add source URL support only for permitted, user-authorized media; validate URL access and do not bypass access controls or copyright restrictions.
- [ ] Add audio waveform as a toggleable editor feature; remove redundant explanatory labels and unnecessary status text.
- [ ] Add an audio visualizer for artists/music video workflows with waveform type, shape, colour, styling and responsive rendering.
- [ ] Allow visualizer layers on images/videos with position, opacity, backdrop filter, title, artist, lyrics sync/stamping, layout, colour, border, shadow and z-order controls.
- [ ] Provide alternative progress display styles (timer, slider, slider-only and other accessible variants) and optional disco-style layouts without compromising readability.
- [ ] Improve pointer handling for trim, timeline positioning, arrangement and placement with pointer capture, cancellation and keyboard alternatives.
- [ ] Add custom audio/video players and controls with accessible native fallback, platform capability detection and honest codec support.
- [ ] Add export watermarks/tags and tier gates where required by product policy; preserve correct branding and disclose export restrictions before processing.
- [ ] Add media background-image adjustments including blur, saturation, sepia and non-destructive effect stacking.

## 11. Offline, service workers, seasons and runtime presentation

- [ ] Audit and improve PWA/service-worker support, offline route handling, cache versioning, stale-while-revalidate policies, update prompts and safe recovery from corrupted caches.
- [ ] Keep private user data and authenticated API responses out of shared/public caches; scope caches by user/session and clear them on sign-out/account switch.
- [ ] Make offline/online requirements explicit per tool and per action; queue only safe, idempotent operations and reconcile conflicts on reconnect.
- [ ] Add local expiry/deadline display for desktop/mobile/web using server-signed deadlines and clear stale/unknown states; server remains authoritative.
- [ ] Build a seasonal design/event engine with typed events, regions/countries, calendars, start/end/duration, priority and theme overlays.
- [ ] Support normal/local events with conservative fallback and verified/typed events only when online date/source validation succeeds; do not infer a user's religion or political identity.
- [ ] Make event design subtle and optional, with user controls, reduced-motion behavior, conflict resolution and automatic cleanup at event end.
- [ ] Keep event metadata, source, time zone and date validity explicit; never let a seasonal layer obscure core controls or accessibility.
- [ ] Add a sound system for themed login/welcome/logout/copy/export/purchase/subscription cues with settings, opt-in, asset licensing and platform fallbacks.
- [ ] Add readback/readability and understandable feedback across tools, especially progress, deadlines, status, units, file sizes and error recovery.

## 12. Occurrence, analysis and future intelligence

- [ ] Define an occurrence/analysis engine for parsing observations, evaluating evidence, computing frequency/likelihood and returning confidence, provenance and uncertainty.
- [ ] Keep deterministic parsing/statistics separate from any future language model or generative AI layer; never present an occurrence percentage as certainty or a causal conclusion.
- [ ] Add test datasets, calibration, bias/error analysis, explainability and privacy review before exposing predictions to users.
- [ ] Reuse the engine for future Ping World intelligence features only after scope, data governance and evaluation standards are defined.
- [ ] Improve assessment ranking/analytics with reproducible statistical definitions and safeguards against misleading small-sample percentages.

## 13. Blog, tool documentation and product explanations

- [ ] Add a future `/blog` section for tutorials, tool walkthroughs, release notes and practical usage education; keep it separate from tool docs/FAQ content.
- [ ] Define reusable tool documentation structure: purpose, how to use, examples, supported platforms, dependencies, limitations, permissions, privacy/data handling, offline/auth/tier requirements, exports, retention and troubleshooting.
- [ ] For every tool, add appropriate SEO metadata, semantic heading hierarchy, breadcrumb/navigation, concise hero description, contextual docs links and FAQ where useful.
- [ ] Ensure each tool documents web, desktop and mobile availability separately and never implies feature parity that is not validated.
- [ ] Add per-tool loading, empty, success, error, retry, offline and permission-denied handling; use lazy loading and caching only where they improve performance and privacy.
- [ ] Document abuse prevention, API protection, retention periods, limitations, tier gates and authentication requirements for each relevant feature.
- [ ] Keep docs generated from canonical tool/config metadata where practical to avoid duplicate descriptions and stale platform claims.
- [ ] Build a developer dashboard for authorized maintenance: user activity/last-login reports, retention reminders, database/server diagnostics, scheduled jobs and data-stream health.
- [ ] Make developer operations least-privilege, audited, rate-limited, confirm destructive actions and separate reporting from mutation.
- [ ] Add scheduled maintenance functions only with dry-run, bounded batches, observability, retries, idempotency, retention policy and recovery controls. Do not auto-delete accounts solely from a three-year inactivity threshold without policy/legal review and user notice.

## 14. Legal, privacy and final product assurance — do this last

- [ ] After the full code, tool, data, permission, access, security and retention audit, map actual processing purposes, data categories, legal bases, processors, recipients, cross-border transfers and retention periods.
- [ ] Research current laws/regulations applicable to Ping World's operator, users and target markets, including Nigeria's Data Protection Act 2023 and NDPC guidance where applicable; determine whether additional consumer, e-commerce, payment, intellectual-property, child-safety or international privacy rules apply.
- [ ] Conduct a data protection impact assessment where processing may present high risk; document decisions, mitigations and any required regulator consultation.
- [ ] Draft privacy notice, terms of service, cookie/storage notice where applicable, acceptable-use rules, subscription/refund/cancellation terms, community/creator rules and relevant tool-specific notices.
- [ ] Ensure legal pages explain actual data collection, local-first processing, camera/file permissions, analytics, AI/automated analysis, identity verification, payment providers, notifications, retention, account deletion, user rights and contact/complaint routes.
- [ ] Ensure terms do not claim absolute/foolproof security, guaranteed availability, unsupported encryption, complete offline protection or legal compliance that has not been verified.
- [ ] Have a qualified lawyer/privacy professional review the final terms and notices for the operator's jurisdiction and intended markets; do not present generated text as a substitute for legal advice.
- [ ] Publish tool documentation and platform descriptions only after feature parity, dependencies, permission requirements, limitations, privacy and support matrices are verified.
- [ ] Run a final accessibility, security, privacy, SEO, performance, cross-platform and legal-content review before public release.

---

## Engineering and completion gates

- [ ] Every engine has a platform-neutral contract, platform adapters, typed failures, JSDoc, cancellation/cleanup and tests.
- [ ] Every account-scoped operation enforces ownership and authorization on the server, not only in the UI.
- [ ] Every paid feature is enforced by a server-owned entitlement policy and tested against tampered client state.
- [ ] Every offline feature documents cache, expiry, reconciliation and data-loss behavior.
- [ ] Every camera/file/microphone/native permission is requested just-in-time and has denial/fallback behavior.
- [ ] Every tool has accurate platform readiness, accessibility, error/empty/loading states and relevant docs.
- [ ] Root Next.js production build, TypeScript, lint, package tests, desktop export/Tauri validation, Expo validation and relevant E2E/security tests run before completion summaries.
- [ ] Record exact CI runs, commit SHA, commands and any outstanding infrastructure/device gates in implementation-status.md.
