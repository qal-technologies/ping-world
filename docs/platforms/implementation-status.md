# Platform Integration — Implementation Status

## Active branch

`platforms-integration`

## Active backlog and latest navigation contract — 2 January 2027

- The consolidated open-work checklist is now [What's Remaining](./WHATS_REMAINING.md), with the first-party ownership and document-engine continuation in [What's Remaining — Part 2](./WHATS_REMAINING_02.md). A plain-text pointer is available in [WHATS_REMAINING.txt](./WHATS_REMAINING.txt).
- The shared calculation engine is already implemented in `packages/core/src/calculationEngine.ts`; its API and Quiz `@eval` integration are documented in [calculation-engine.md](../developer/calculation-engine.md). Remaining work is coverage, cross-platform parity and additional domain integrations, not creating a second parser.
- Navigo now uses scoped same-origin navigation by default. Individual calls must pass `external: true` to allow a safe external HTTP(S) destination; `NavigoLink` exposes the same opt-in prop. External links always use hard navigation and never SPA push/replace.
- Generic router adapters and the Next adapter enforce the explicit opt-in at dispatch. Core and adapter tests have been updated. Full repository CI passed on code commit `94b067269e894a3595b9d5a6cc04c9949bc25c8e`: [platform client checks](https://github.com/qal-technologies/ping-world/actions/runs/53274085689) and [Quiz quality checks](https://github.com/qal-technologies/ping-world/actions/runs/53274085623). Browser E2E and clean external-consumer/tarball validation remain required before declaring Navigo release-ready.
- The earlier 28 December migration notes below describe the initial external-link support and are superseded by this explicit opt-in contract.

## Completed foundation work

- [x] Shared capability matching and implementation resolution.
- [x] Adaptive layout resolver and bounded-concurrency task orchestration with cancellation, progress and failure propagation.
- [x] Runtime capability snapshot factory and browser feature detection without user-agent sniffing or automatic permission prompts.
- [x] Mobile runtime/accessibility detection for touch, audio playback, haptics, local files/storage and reduced-motion preference.
- [x] Desktop runtime capability detection combining browser APIs with Tauri file adapters.
- [x] Versioned user preference model with validation/normalization and privacy-safe defaults.
- [x] User-editable shared preferences on web, desktop and mobile: sound/haptics/local-processing controls where supported, with platform-local persistence.
- [x] Platform-neutral interaction, feedback, preferences, file, storage and media-engine contracts.
- [x] Framework-agnostic serial request queue with exactly-once settlement, mode-aware cancellation and cleanup; covered by shared-core tests.
- [x] Web, desktop and mobile alert, confirmation, prompt and toast renderers backed by the shared interaction contract and request queue.
- [x] Shared Ping World product metadata and compact brand tokens, including semantic surfaces, spacing, motion and elevation.
- [x] Framework-independent `@ping-world/pw-color` engine with eight distinct palettes, immutable theme snapshots, subscriptions, semantic CSS variables and WCAG contrast helpers.
- [x] Eight Pro colour profiles in settings: Classic, Pink, Green, Red, Blue, Orange, White and Paper; retired profile IDs migrate safely, with legacy Compact preserved as compact density.
- [x] Accessible foreground tokens for primary, secondary, accent, success, warning, danger and cyan roles; CTA gradient foreground contrast is covered by automated AA regression tests.
- [x] Profile-aware navbar titles and underlines, shared buttons and borders, logo tinting, toast/QR glows, ambient orbs, glitter and background shades.
- [x] Preserved glass blur and surface transparency; legacy translucent backgrounds and borders retain their original opacity while adopting profile colours.
- [x] Serializable cross-platform tool catalogue.
- [x] Curated tool relationships and shared recommendation ranking by curated links, category, tag and keyword similarity.
- [x] Web recommendation section automatically appended to catalogue-matched tool routes.
- [x] Opt-in Web Audio feedback with trusted-gesture unlock; browser/desktop haptics are feature-detected and mobile uses React Native vibration.
- [x] Browser/WebView local storage and versioned preferences adapters for lightweight, non-secret state.
- [x] Mobile AsyncStorage and preference adapters.
- [x] Tauri 2 desktop shell with least-privilege base capabilities.
- [x] Replaced the Vite renderer with a dedicated Next.js App Router static-export renderer; typecheck, static export and Tauri native-host validation pass in the latest CI run.
- [x] Expo / React Native mobile shell with safe-area-aware navigation and adaptive grid density.
- [x] Desktop keyboard search shortcut and Escape-to-close behavior.
- [x] Offline desktop font fallback and navigation/search accessibility semantics.
- [x] GitHub Actions validation for all three clients, including Tauri native host compilation.

## Latest GitHub Actions validation

The latest colour-profile and cross-platform validation completed successfully on commit `9c33602b69318ba25170a7f34c1044517de01b54`.

- [x] Root Next.js TypeScript check and full repository test pipeline, including colour parsing, palette distinctness, semantic foreground contrast and CTA gradient AA tests.
- [x] Root Next.js production build.
- [x] Desktop Next.js typecheck and static export.
- [x] Desktop shared-core, platform-web and config regression tests, including legacy Pro preference migration.
- [x] Tauri icon generation and native-host compile check.
- [x] Mobile TypeScript check and Expo SDK dependency compatibility check.

GitHub Actions: [platform client checks](https://github.com/qal-technologies/ping-world/actions/runs/52198367979). Vercel deployment status remains separate from these repository checks.

## Still required before calling platform foundations complete

- [x] Browser file selection, chunked reads, streaming save-picker writes and capped Blob fallback exports.
- [x] Tauri native file selection, chunked reads, app-cache temporary writes and user-selected destination exports.
- [x] Expo native file picker, chunked reads/writes in app document storage, native sharing and opaque handle release.
- [x] Shared file utility functions for chunk limits, cancellation errors and safe export filenames.
- [x] Generated Ping World desktop icon assets from the committed SVG source during Tauri development/build.
- [x] Native mobile audio feedback using one reusable Expo Audio player and a tiny locally cached sound asset; microphone and background-audio permissions are disabled.
- [x] Desktop and mobile runtime capability reporting for available browser/native file, audio, haptics and storage features.
- [ ] Validate native audio feedback and capability reporting on physical Android/iOS devices.
- [ ] Full Tauri packaging and physical Android/iOS build/device validation.
- [ ] Validate the desktop static export in a real Tauri WebView on each supported desktop OS.
- [ ] Cross-platform smoke tests for navigation, settings, dialogs, feedback, file workflows and failure recovery.

## Website audit and tool quality phase

The website audit and tool-quality phase is now proceeding in parallel with remaining platform validation. Keep new platform shells frozen while the audit prioritizes real tool upgrades:

- [x] Centralize website SEO, locale, theme colour, logo, manifest and application-description metadata in `packages/config/data/product.json`; the web root layout consumes this configuration directly.
- [x] Synchronize Tauri and Expo application names, versions, schemes and identifiers from the canonical product configuration before native commands.
- [x] Add desktop and mobile Word Counter workspaces using the shared Unicode-aware `packages/core/src/textAnalysis.ts` engine.
- [x] Add focused shared-core regression tests for text analysis. Desktop/mobile catalogue readiness remains `planned` until the client checks and platform smoke tests pass.
- [x] Add reusable date, math and grapheme-safe text utilities to `packages/core`, with direct package exports.
- [x] Add codec-independent image processing with dimension planning, cancellation, progress, output metadata and cleanup.
- [x] Add a browser image codec using `ImageBitmap`/`OffscreenCanvas` with a DOM canvas fallback.
- [x] Reuse the shared image engine in media upload optimization and PDF image compression.
- [x] Add a shared WebP-first storage optimizer with JPEG size comparison for opaque formats, actual MIME validation, cancellation and safe fallbacks.
- [x] Apply local image optimization before cloud-bound quiz image and response attachment uploads; derive stored file extensions/content types from the encoded output.
- [x] Preserve PNG transparency and avoid destructive conversion of animated/vector formats.
- [x] Export independent word, sentence, grapheme, line and paragraph segmentation helpers and counters; reuse them inside text analysis and grapheme-safe text utilities.
- [x] Connect the web rich-text editor's live word, character and reading-time metrics to the shared Unicode-aware text-analysis engine.
- [x] Refactor AutoCorrect to use shared locale-aware word counts, calculate accuracy as the uncorrected-word ratio, honor language/sensitivity settings, avoid ASCII-only token handling, and expose immutable history snapshots plus listener cleanup.
- [x] Add Unicode grapheme fallback coverage for combining marks, skin-tone modifiers, ZWJ emoji, regional-indicator flags and CRLF clusters when `Intl.Segmenter` is unavailable.
- [x] Repair the AutoCorrect live preview so it displays the analyzed correction result and refreshes suggestions even when no correction is committed.
- [x] Add reusable QR payload builders and connect the web QR generator to them, including a contact-card form. Harden contact cards with vCard escaping and email/phone/website validation; ignore passwords for open Wi-Fi payloads and handle clipboard permission failures.
- [x] Generate the web app manifest from `packages/config/data/product.json` and remove the duplicated static manifest.
- [ ] Run and confirm the latest root production build, desktop typecheck/static export and shared-core regression suite after these utility integrations.

1. Inventory every route, page, API route, tool and feature against actual production behavior.
2. Identify incomplete, duplicated, placeholder, unsafe or broken implementations.
3. Review authentication, authorization, input validation, secrets, storage, file handling, network calls, dependencies and abuse surfaces.
4. Review accessibility, responsiveness, interaction feedback, performance, SEO, error states and consistent design.
5. Research real user complaints and unmet needs from credible public sources, then prioritize improvements by severity, user impact and implementation cost.
6. Upgrade existing tools to production-quality standards before adding more tools.

## Scope and readiness notes

- Desktop and mobile provide functional workspace shells. The first Word Counter workflow is wired to the shared text-analysis engine on both clients; its catalogue readiness remains planned pending client checks and device smoke tests. Other native tool integrations remain planned.
- Catalogue readiness remains truthful: native tool integrations stay planned until each engine, UI and test set is complete.
- Desktop filesystem permissions are scoped to user-selected paths and the app-cache temporary export area; no unrestricted filesystem grant is present.
- Browser local storage and mobile AsyncStorage are for lightweight non-secret preferences/state, not credentials or large media files.
- No implementation changes are intended for `main`; all active work is on `platforms-integration`.


## Tool quality pass — 25 December 2026

### Implemented in the branch (CI confirmation pending)

- [x] Shared quiz scoring/evaluation, weighted checkbox scoring, latest-answer deduplication and draft validation.
- [x] Reject invalid choice IDs, broken branch destinations, self-branches and cyclic direct branch routes; validate true/false options and logic true destinations.
- [x] Serialize quiz builder autosaves and discard stale queued revisions; share branching detection across quiz renderers so logic, input and option fallback routes all suppress misleading linear progress.
- [x] Include unanswered questions on the actual participant path in category totals; deduplicate answers before scoring on both client and server.
- [x] Harden quiz CSV export with standards-compliant cell quoting, formula-injection protection and download URL cleanup.
- [x] Extract browser audio analysis/editing into `packages/platform-web`; add real file playback, sample-derived waveform, estimated BPM/key/frequency bands, decoded-memory bounds, stereo-preserving WAV trimming, up-to-50-segment batch extraction and fade processing.
- [x] Add selected-range audio preview, fade-in/fade-out controls, multi-range segment selection and individual WAV downloads.
- [x] Extract image crop, color-key background removal, transparent-edge trimming, white JPEG flattening and MIME-verified Canvas export into `packages/platform-web`; enforce device-memory-aware pixel limits.
- [x] Use the shared PNG encoder and html2canvas modern-color normalization for profile-picture and business-card downloads.
- [x] Extract business-card QR selection into core; website links are HTTP(S), email links are mailto, and contact fallback is a vCard.
- [x] Route image/audio/video uploads to their respective editors and reset stale workspace state when changing media modes.
- [x] Bound browser video trim exports to 250 MB, add cancellation, stop captured tracks and prevent replacement uploads from silently interrupting an active export.
- [x] Align anonymous inbox sends with deployed database fields; persist inbox preferences in Auth user metadata instead of nonexistent profile columns.
- [x] Add an RLS-safe public-board endpoint that checks trusted paid access and the owner's explicit public-board preference; remove sender country/timezone collection.
- [x] Persist inbox read/delete actions with recipient-scoped Supabase mutations and synchronize the local cache afterward.
- [x] Add regression tests for image pixel operations, audio WAV encoding, business-card QR links, quiz branch cycles and answer deduplication.

### Remaining quality gates

- [ ] Confirm the latest GitHub Actions run for root Next.js build, core tests, platform-web tests, desktop typecheck/export and mobile checks. No new test/build result is claimed yet.
- [ ] Apply the `DROP POLICY IF EXISTS "Anyone can send anonymous messages" ON public.messages;` statement to the live Supabase project. This was deliberately **not** executed from this code pass. Until applied, direct anonymous Supabase INSERTs can bypass the API rate limit.
- [ ] Replace the current per-process anonymous rate limiter with a shared atomic store/RPC before public launch.
- [ ] Decide whether public-board messages require per-message moderation; the legacy `is_approved` column currently has no approval UI and the current board behavior displays active messages when the owner enables the board.
- [ ] Mature image editing: non-destructive layer stack, masks, undo/redo, selection tools, adjustment layers and batch conversion/export.
- [ ] Mature audio editing: speed/pitch and beat controls, and additional codecs such as MP3/AAC where browser/native encoders are available.
- [ ] Mature video editing: timeline, split/merge, titles/overlays, audio tracks and an MP4/WebCodecs path where supported; current browser trim output depends on MediaRecorder support and WebM availability.
- [ ] Mature quiz/form parity: matrix/grid question types, reusable question bank/templates, richer per-answer feedback, autosave/draft recovery, partial submissions, robust multi-page navigation and response analytics.
- [ ] Test exports and media performance on physical Android/iOS devices and desktop browsers; test large-file failure/cancellation paths.


## Tool quality hardening — 2026-12-26

### Shared engines and metadata
- Added shared quiz evaluation and score calculation, including stable option-ID/index normalization, short-answer piping, weighted checkbox partial credit and duplicate-answer handling.
- Added quiz draft validation for incomplete questions, invalid answer keys, missing route targets and branch cycles (including category and normal-progression edges).
- Moved quiz piping and conditional evaluation into `packages/core`; the old app module is now a compatibility adapter for media-tag helpers.
- Added shared anonymous message payload normalization and attempt-scoped quiz response media path validation.
- Centralized tool metadata in `packages/catalogue` with short/detailed descriptions, keywords, related IDs, access requirements, execution capabilities and platform readiness. Billing configuration is in `packages/config/data/billing.json`; Pro style configuration is in `packages/config/data/appearance.json`.

### Quiz
- Client and server use shared answer evaluation and weighted checkbox scoring. Unkeyed written responses are excluded from automatic marks and remain manually reviewable.
- Server scoring no longer trusts client-supplied correctness flags in answer history. Duplicate answers are deduplicated, and the score denominator excludes ungraded open responses.
- Remote submissions require a verified attempt. The scoring path is derived from saved attempt state rather than the final response payload; the attempt snapshot records the visited-question set.
- Upload answers are checked against the current quiz/attempt/question path and verified against the response storage bucket before they can earn credit. Per-question size limits are checked at signing and again against stored object metadata.
- Save-time validation blocks malformed drafts and detected route cycles.
- Branch-aware submission scoring now reconstructs the progressive path on the server from the immutable attempt question snapshots and server-stored answers, using the shared branch resolver. Participant-supplied visited IDs are no longer treated as proof of the active branch path at final scoring. Full high-stakes/proctored readiness still requires adversarial E2E coverage, stronger identity controls and abuse monitoring.
- The all-branches scoring mode is now frozen from server-owned quiz settings at attempt creation; save requests cannot switch the scoring denominator by submitting a client-controlled flag.

- [x] Recompute progressive branch paths from server-stored attempt answers and immutable question snapshots before final scoring; exclude abandoned-branch answers from the verified scoring path.
- [ ] Add adversarial API tests for tampered visited IDs, stale branch answers, edited quiz definitions and conditional/piped branch expressions.

### Media
- The Editor view now starts with one image/audio/video upload surface. File classification selects the relevant editor; no separate image/audio/video tabs were added.
- The image editor, audio visualizer and video editor receive the selected file through their initial-file contracts. The image editor no longer imports a type from its parent route; shared canvas types live in `src/components/media/types.ts`.
- Profile-picture and business-card exports use the shared DOM capture engine and the `html2canvas-pro` dependency. Business-card QR payloads resolve to a valid website URL, a `mailto:` link, or a vCard fallback.
- Audio analysis now provides a sampled waveform, estimated key/tempo and frequency-band data. The UI displays the analyzed waveform for uploaded audio and a generated oscillator preview when no file is loaded. Audio trimming uses the shared engine and WAV encoding.
- Video trimming is routed through the shared video engine, with browser-side limits and cancellation. It is still a lightweight browser export path, not a full multitrack/frame-accurate editor.
- Remaining limitation: profile/business-card exports have been migrated to the corrected capture path, but browser-level visual regression/export verification is still required across Chromium, Firefox and WebKit. Image editing also needs further feature and UX parity work with mature editors.

### Anonymous inbox
- Shared validation normalizes recipient IDs, message content and sender tags; control characters are removed from sender metadata.
- Public inbox submission has a nonintrusive honeypot. Public board reads are bounded, and a missing recipient no longer creates a fake local inbox.
- Privacy copy no longer promises that the message itself cannot contain identifying details.
- Remaining limitation: rate limiting is process-local/in-memory. Production-scale abuse protection needs a shared database or edge-backed limiter, monitoring and moderation/reporting workflows.

### Pro interface and pricing
- Pricing, tier limits, flexible add-ons and Pro style palettes are read from the shared config package.
- Tool discovery now checks the catalogue's `access.minimumTier` rather than obsolete per-card `proOnly` flags.
- Settings include the first Pro-only style selector and persist its accent/style preference through the shared preferences contract. Platform-specific layout refinements and end-to-end entitlement checks remain in progress.

### Verification state
- Do not infer test success from commits. The latest GitHub workflow run must finish with successful jobs before marking these changes verified. Vercel build-rate limits have previously prevented a web deployment check; this is separate from local TypeScript/test validation.


### CI follow-up — 2026-12-26

The latest completed platform workflow (run `51867277308`, before the newest fixes) reported:
- Mobile typecheck and Expo compatibility: passed.
- Desktop config verification, typecheck, Next.js build and core tests: passed.
- Desktop platform tests: failed because importing the DOM capture module eagerly required `html2canvas-pro` in the Node test process. The renderer is now lazy-loaded and the test-only module declaration is isolated from the web app type graph.
- Root web build: failed in Turbopack while resolving Next.js internal Google-font modules. The root production build now explicitly uses the supported `next build --webpack` path; development remains on Turbopack.

These fixes are on the current branch head but have not yet been covered by a fresh workflow run. The current Vercel check remains blocked by the build-rate limit. Do not mark the latest web build or platform tests as passing until a new run confirms them.
 

## 2026-12-26 — Tool quality and shared-engine hardening

### Completed in this pass
- Replaced the separate Media Editor / Audio / Video navigation modes with one Editor workspace. The selected file is classified and the matching image, audio or video editor is conditionally rendered.
- Added a framework-independent image export renderer in `packages/platform-web/src/imageEditorEngine.ts`. It validates dimensions and pixel budgets, applies rotation/flips and image filters, draws text/shape overlays, exports the requested PNG/JPEG/WebP format, and releases the canvas backing store.
- Moved the media canvas element contract out of the route page and into a dedicated media type module.
- Replaced the legacy `html2canvas` 1.4.1 dependency with `html2canvas-pro` 2.6.9 for DOM exports. Profile-picture and business-card exports now use the shared DOM capture path; modern CSS colour syntax is supported.
- Centralised image upload limits across Image Editor, Profile Picture Maker and Business Card Maker. Business-card QR targets now prefer a validated public website URL, then a valid `mailto:` address.
- Added browser audio file/duration/sample limits, chunked WAV encoding, progress reporting, cancellation, metadata preflight cleanup and Web Audio context disposal.
- Centralised video upload/export limits and retained the bounded, cancellable WebM trim path. The web editor is not yet a multi-track or full desktop-class video editor.
- Quiz builder and page now use the same flexible entitlement tier; saved assessment limits are visible and checked before creation/save. Database-side count enforcement serializes per-user inserts and excludes template records.
- Quiz validation rejects unsupported question types and empty input-branch keywords. Shared evaluation, weighted checkbox scoring, answer deduplication and piping remain in `packages/core`.
- AnonLink custom IDs now have a database-backed profile field, collision validation, public inbox/board route resolution and migration backfill. Message delivery uses an atomic active-inbox capacity RPC with a fallback path for deployments that have not applied the migration.
- Replaced absolute anonymity claims with accurate sender-identity and abuse-prevention wording.
- Pricing tiers, limits, comparison rows and Pro appearance options are now derived from the shared product configuration; the tool catalogue has short/detailed descriptions, keywords, related tools, access and execution metadata.

### Deployment and validation notes
- Apply `supabase/migrations/20261226093000_anonlink_and_quiz_limits.sql` before enabling custom AnonLink URLs or relying on database-enforced quiz/inbox limits.
- The web audio/video limits are intentionally conservative. Desktop-grade media processing and a native multi-track timeline remain future work.
- Do not mark Quiz, Media or AnonLink as fully mature based on the presence of their interfaces. They remain under functional parity and end-to-end validation.
- CI must confirm the current branch after these changes. No build or test result is claimed by this documentation update.

- Removed the root layout's build-time `next/font/google` dependency. Syne, Space Grotesk and JetBrains Mono are now bundled from pinned Fontsource variable packages while retaining Ping World's existing CSS font-variable contract.

- Tool search records now derive from the shared catalogue; only true sub-workflows (such as PDF book creation and conversion) remain separate search features. The catalogue stores one short `description` plus one `detailedDescription`, avoiding duplicate short-description fields.
- Tool execution metadata now has typed access/execution contracts and can reference engine-owned limits through `limitsSource` instead of copying file-size numbers into tool records.
- Pro appearance presets now carry primary and secondary accents, density and layout. The web settings preview shows these choices, and the Pro-only preference applies the selected layout/density at the document root.

- Video export now supports bounded 0.5×–2× playback speed and optional audio muting, with the original preview playback rate restored after completion. Adjusted output duration is validated before export.
- Audio trim and batch export support optional peak normalization. Batch output has a combined 100 MB ceiling in addition to per-segment, decoded-sample, duration and segment-count limits.
- AnonLink public boards now expose only explicitly approved messages and include non-expiring messages. Inbox owners can approve/unapprove messages; the owner inbox preserves explicit false moderation state when merging local and remote records.

- Updated `html2canvas-pro` to 2.7.0 in the root app and shared web adapter; profile, business-card and other DOM capture paths use the shared renderer.

- Added root `npm run typecheck`, `npm run test:core`, `npm run test:platform-web` and combined `npm test` commands so shared logic tests have a repeatable entry point.

- Added a reusable packages/core/src/quizRouting.ts engine for option, input-keyword and logic-question branches; the public quiz taker now delegates branch resolution to it. Added deterministic routing regression tests.
- Quiz persistence now uses authenticated PUT /api/quizzes/[id] instead of client-side table upserts. The API validates drafts, verifies ownership, preserves server-owned moderation state, rate-limits saves and returns structured quota/slug errors.
- AnonLink inbox reads, message seen/approval/delete actions and inbox settings now use authenticated APIs. The client no longer directly queries or mutates the messages or profiles tables for these workflows; local-first fallback remains for inbox reads.
- Expanded the Pro appearance model with shared navigation/effect choices and optional custom WebP backgrounds. Web settings compress the chosen still image locally and cap the stored WebP at 350 KB; the main layout applies these options only while the account has the Pro entitlement. Mobile retains a top navigation fallback when desktop sidebar mode is selected.
- Added tests for Pro preference normalization, WebP input validation and the shared quiz routing engine.
- Research-informed product priorities: quiz branching/response workflows need dependable validation and usable response management; media exports need output fidelity and predictable dimensions; anonymous inboxes need recipient-controlled visibility, filters, blocking/reporting and transparent privacy. Treat parity as ongoing work, not a completed claim.
- HybridStorage owner-scope hardening is validated on commit `65913c3` by GitHub Actions runs [53312875696](https://github.com/qal-technologies/ping-world/actions/runs/53312875696) and [53312875697](https://github.com/qal-technologies/ping-world/actions/runs/53312875697). The results cover root tests/typecheck/Next.js production build, desktop renderer/static export/shared tests/Tauri native host, mobile Expo compatibility/typecheck, and targeted storage lint. This does not yet certify the entire multi-account storage audit.

- Added reusable recipient word filters to the core package. AnonLink owners can manage up to 40 private word/phrase filters; matching submissions are filtered before persistence, and senders are told that recipient filters may apply.
- Added authenticated, paginated quiz-library reads and exact counts. HybridStorage uses these APIs for quiz sync/counts, with local cache fallback, rather than repeating direct client-side table reads.
- Image export now carries preview zoom/pan into the shared canvas engine and scales blur radii to export resolution so the saved result more closely matches the visible editor state.
## Additional hardening — 26 December 2026

### Completed in this branch
- Kept Media Studio's existing single Editor workspace and automatic image/audio/video classification. The upload route rejects unsupported formats and applies shared size limits.
- Extracted image export rendering into the shared image editor engine; ImageEditor now delegates transforms, overlays, format selection and pixel-budget validation rather than owning the export algorithm.
- Improved shared DOM capture for profile pictures and business cards: image/font decode wait is bounded, cancellation is respected, and requested high-DPI output scale is reduced when necessary to stay within the configured pixel budget.
- Confirmed html2canvas-pro 2.7.0 is already the installed root dependency and lockfile version. It supports OKLCH and other modern CSS Color 4 functions; no unnecessary version change was made.
- Business-card QR payload generation uses the shared core builder and prefers a normalized website URL, then a mailto URL, then a vCard. Regression coverage verifies website and email destinations.
- Quiz flow validation now normalizes category names and end/group route tokens consistently with runtime routing. Added tests for mixed-case category and route values.
- Repaired the AnonLink migration custom-link backfill CTE and added a guard against collisions with existing usernames/custom IDs.
- Verified the existing Pro appearance flow: settings, preference normalization, billing config, CSS navigation/effect layouts and WebP background compression are already present. No duplicate implementation was added.

### Still requires validation or follow-up
- The latest HybridStorage owner-scope commit has passed its recorded GitHub Actions checks (runs `53312875696` and `53312875697`). Future changes still require fresh checks; the broader account-isolation audit remains open.
- Apply the AnonLink/quiz SQL migration in a test Supabase project and verify the trigger/RPC behavior before production deployment.
- The browser audio/video engines are functional bounded processors, not full multi-track timeline editors. Desktop-grade editing still needs a native adapter and platform validation.
- HybridStorage still contains direct Supabase operations for some legacy non-quiz data types. Quiz library/saves and AnonLink workflows are API-backed; continue migrating recurring non-quiz operations selectively rather than creating an unnecessary API for every one-time call.
- The large QuizBuilder, BusinessCardMaker and ProfilePicMaker components remain candidates for incremental component extraction after behavior and tests are stable.
## Configuration and Quiz builder work — 26 December 2026

### Completed in this branch
- Split the former monolithic product JSON into product, platform identity, billing and appearance domain files under `packages/config/data`.
- Added typed domain modules and aggregate exports, plus explicit package subpath exports.
- Moved reusable pricing benefit descriptions into shared billing data; the pricing page now derives benefit copy from that source rather than maintaining a duplicate list.
- Updated AppContext to read Pro appearance settings from the dedicated appearance export.
- Added an isolated config TypeScript compile/test target and included it in the root test script.
- Added shared Quiz builder operations for grouping, question movement, category reordering, assignment and disbanding; the React builder now delegates to these operations.
- Fixed category reorder semantics so unrelated questions retain their original array positions.
- Tightened premium metadata readers to accept `unknown` values rather than `any`.

### Validation still required
- No successful current-head CI run is available yet. GitHub Actions returned no workflow run for the latest connector-created commits, and Vercel still reports a build-rate-limit failure.
- Run `npm test`, `npm run typecheck` and `npm run build` in a full checkout before treating the refactor as verified.
- Validate all config consumers across web, desktop and mobile after package linking in their actual workspace builds.
## Latest configuration, Quiz and CI pass — 26 December 2026

### Completed in this branch
- Split product metadata, platform identity, billing and appearance into separate configuration domains; updated the aggregate package exports, package subpaths and web/desktop/mobile TypeScript aliases.
- Moved pricing feature-benefit copy into shared billing configuration and removed the pricing page's duplicate copy array.
- Updated desktop/mobile identity synchronization to read the separate product and identity files.
- Aligned desktop `html2canvas-pro` to 2.7.0, matching web.
- Extracted quiz grouping, question movement, category ordering, assignment and disbanding into the reusable core quiz builder engine.
- Fixed category reordering to preserve unrelated question slots.
- Extracted the question explanation dialog from QuizBuilder and fixed a stale-state overwrite in its save handler.
- Added config package tests to root and desktop scripts. CI now runs root typecheck/tests and desktop config tests.
- Confirmed Profile Pic Maker and Business Card Maker call the shared `captureElementToBlob` engine; Chat Editor uses the shared DOM capture renderer rather than its own html2canvas implementation.

### Validation status
- The latest PR head still has no recorded GitHub Actions workflow run. The only reported status is Vercel's build-rate-limit failure.
- The workflow has been expanded to execute root typecheck/tests and desktop config tests, but its new steps remain unverified until an actual run completes.
- Full browser export verification, Supabase migration testing and platform builds remain required.
### Quiz reliability follow-up
- Extracted a framework-independent serialized latest-write queue into `packages/core/src/serializedWriteQueue.ts`. Quiz draft autosave now uses this shared primitive; stale queued writes are coalesced, writes remain ordered, and a failed write does not poison later saves.
- Added regression tests for queue ordering, invalidation and recovery, plus quiz question/category grouping, movement, assignment and disbanding.
- Quiz validation now rejects category names that differ only by casing. This prevents the builder presenting separate groups that runtime branch resolution would otherwise treat as the same category.
- The quiz editor now remounts when its active quiz ID changes, preventing React state initialized from one assessment from leaking into another.
- Public quiz attempt requests send authenticated session tokens through standard Bearer authorization headers rather than including them in JSON request bodies. API routes continue accepting legacy body tokens for compatibility while clients migrate.
### Shared quiz domain contracts
- Moved Question, QuizOption, InputBranchRule, Question, Details, QuizTakerResponse and Quiz interfaces into `packages/contracts/src/quiz.ts`.
- QuizBuilder, PublicQuizTaker, quiz sections, default templates and HybridStorage now import domain types from `@ping-world/contracts`, not from the Next.js route.
- The old `src/app/(main)/quiz/index.ts` remains a compatibility re-export while retaining the legacy `quizHaptic` alias.
- Extracted generic browser haptics into `packages/platform-web/src/haptics.ts`; quiz and notification components now use the platform adapter rather than a route-owned runtime function.
- Added explicit `@ping-world/contracts/quiz` and `@ping-world/platform-web/haptics` package subpaths and added contracts as a mobile dependency.
- Production consumers now import only the domain they need: pricing and premium logic use the billing subpath, AppContext uses appearance, and checkout metadata uses product identity. This avoids routing every consumer through the aggregate configuration entry point.
- Config contract tests additionally verify tier ordering, non-negative prices and limits, comparison coverage for every tier, and Pro appearance style identifiers.

### Quiz production-readiness pass (in progress)
- Corrected the shared bearer-token parser used by authenticated API routes; added strict token-character parsing and regression tests. The bounded large-body token route now passes its explicit 240 KB maximum to the token verifier, matching its 256 KB request-body limit.
- Extracted bearer header parsing into the framework-independent core package so API consumers share one implementation.
- Unified persisted quiz response total scoring with the shared core scoring engine instead of maintaining a second route-local denominator/earned-score algorithm. Per-question correctness details remain generated server-side.
- Hardened shared scoring so skipped answers cannot receive credit from a retained earlier answer while their reached question still contributes to the possible score. Added regression coverage for skipped uploads, unanswered reached questions, keyless written responses and weighted checkbox scoring.
- Quiz is not yet declared production-ready. Remaining work includes end-to-end authoring/respondent/recovery flows, branching and piping parity, manual grading/reporting, file uploads, accessibility, API authorization/data-integrity review, and CI validation.
- Added and tested a reusable active-path reconciliation primitive for progressive quizzes. It is intentionally not yet wired into the live taker: the current server attempt API merges visited IDs to protect required-question and scoring integrity. Client-only path replacement would make preview and persisted results disagree, so server-side branch-transition validation must land before this helper is enabled.
- Added a shared Quiz attempt-action parser. Unsupported explicit actions now return HTTP 400 rather than silently falling through to the save path; omitted actions remain compatible with older clients.
- Corrected core test imports to match the actual TypeScript test output tree. The previous paths in several core tests did not match `rootDir: ".."` and `outDir: "../../.pw-core-tests"`, so they could fail before exercising the code.


## Quiz live-room foundation (in progress)

- [x] Shared copy/share payload detection with optional QR output; local-only file references and oversized payloads are excluded from QR generation.
- [x] Quiz and Anonymous Link copy/share entry points use the shared share button.
- [x] Timed reveal runtime primitives support pause/resume, per-question durations, explicit host reveal and ordered room event sequences.
- [x] Live-room contracts include competition, teaching and examination purposes; configurable reveal/advance policies; privacy visibility for leaderboards; reactions; and participant answered/seen event types.
- [x] Shared leaderboard projection supports dense ranking by default, optional competition/ordinal modes, grouped rankings, multi-criteria sorting, score-time tie-breaks, tie-preserving pagination and a deliberately limited public data shape (no answer contents or contact data).
- [x] Shared reveal/advance policy helpers cover host-controlled reveal, timer reveal, all-participants-answered reveal, host advance, all-seen advance and delayed advance.
- [ ] Persisted room lifecycle, immutable question snapshots, host/participant authorization, join codes and participant session management.
- [ ] Database-enforced private realtime channels, Broadcast/Presence authorization and reconnect/resync flow.
- [ ] Host and participant live-room interfaces, answer submission/seen acknowledgement, score aggregation and reaction UI.
- [ ] End-to-end security, idempotency, abuse/rate-limit and load tests.
- [ ] Audio interaction (separate WebRTC/SFU capability; not part of the first release).
- [ ] Quiz production-readiness remains incomplete until the outstanding assessment and live-room flows are implemented and verified.


## Quiz Live Room and reusable ranking (in progress)

- [x] General-purpose ranking engine in packages/core/src/ranking.ts, independent of Quiz UI and room persistence.
- [x] Ranking supports multi-criteria ascending/descending order, stable display ordering, null placement, numeric tolerance buckets, pagination and dense/competition/ordinal ranking policies.
- [x] Quiz leaderboard now uses dense ranking by default: ties at 1 are followed by rank 2. Speed tie-break is opt-in and only used when all participants in a score group have valid durations.
- [x] Privacy-safe Quiz leaderboard projection omits raw answers and contact/account details.
- [x] Versioned live-edit core supports host-only question correction, appending and removal of upcoming questions, settings changes and feature toggles. Commands use idempotency keys, separate content/settings revisions, per-question revisions, bounded version history, host capability checks and allowlisted setting keys.
- [x] Question edits require explicit handling for active/revealed answers (reopen/reset, regrade or preserve); server persistence must perform reset/regrade atomically before publishing scores.
- [x] Participant feature-request lifecycle: idempotent creation, per-participant rate limits, host approval/denial, own-request withdrawal and pending-only resolution. Approval can enable only a feature with an installed adapter.
- [x] Host and participant room projection contracts are separated; host-only settings and pending requests are not part of the participant snapshot.
- [x] Vendor-neutral future chat port and message/settings contracts are defined; chat is disabled until its transport and moderation are implemented.
- [ ] Persist room snapshots, question revisions, host edit idempotency keys and audit events transactionally. The current edit and request reducers are framework/database-independent foundations, not yet connected to persisted room APIs.
- [ ] Implement host/participant API authorization, room-scoped RLS and private Broadcast/Presence.
- [ ] Build distinct host and participant live-room interfaces, including live edit controls and participant feature requests.
- [ ] Implement persistent answer reset/regrade and rebuild leaderboard after question correction.
- [ ] Add chat transport, moderation and retention only when ready; chat contracts exist but the feature remains unavailable until a secured adapter is installed.
- [ ] Add WebRTC/SFU audio as a separately permissioned capability.
- [x] Shared-core tests and full application TypeScript check passed in GitHub Actions run `51962666636` (Node 22.18.0).
- [x] Run the complete `npm test` package matrix and application typecheck in Quiz quality workflow `51987188919`.
- [x] Run the root Next.js production build and desktop static export in platform workflow `51987188839`.
- [ ] Run end-to-end security, abuse, concurrency and load validation for Quiz and Live Rooms.


### Grouped quiz question ordering

- [x] Add a shared stable question index mapping that separates persisted source indices from contiguous display/taking indices and exposes question/group lookup maps.
- [x] Preserve internal question order when moving an entire group as one unit; group movement is bounded and leaves ungrouped questions as independent ordered units.
- [x] Add regression coverage for interleaved legacy groups, source/display index mapping, stable question identity, group boundaries and group movement.
- [x] Wire the shared index projection into normal quiz-taking; restore the active question by stable ID and retain ID-based answer/branch associations.
- [x] Use the same persisted group order in the Live Room preparation snapshot and its shared sequence preview.
- [ ] Build the dedicated Live Room session question renderer; room preparation is not a running live session.
- [ ] Create the dedicated /quiz/live workspace and connect the quiz-card Go Live action to the authenticated room-creation API. Branched assessments must be excluded from Go Live.


### Generic index mapping engine

- [x] Extract the source/display/group index mapping into a reusable framework-independent core engine at `packages/core/src/indexMapping.ts`.
- [x] Expose stable item-key lookup, source-to-display and display-to-source maps, group indices/boundaries/sizes, safe key handling and duplicate-key validation.
- [x] Add configurable group ordering and whole-group movement while preserving member order.
- [x] Adapt Quiz grouped question mapping and group movement to the generic engine.
- [x] Export the engine through `@ping-world/core/index-mapping` and the core root entry point.
- [x] Add a developer-facing API guide at `docs/developer/index-mapping-engine.md`.
- [x] Add dedicated generic engine regression tests and retain Quiz adapter regression tests.
- [x] Confirm the generic index-mapping and Quiz adapter regression tests, application typecheck and production build in GitHub Actions run `51987188919` / `51987188839`; the current follow-up run also passed Quiz quality after the live group-order propagation fix.
- [ ] Integrate the mapping into normal quiz-taking and the dedicated Live Room question projection.

### Live quiz preparation and grouped taking


### Live quiz preparation and grouped taking

- [x] Normalize grouped questions into contiguous taking order through the generic index mapping engine.
- [x] Restore saved taking position by stable question ID so legacy numeric indices cannot point to the wrong question after normalization.
- [x] Add generic group navigation helpers for resolving groups by key/index, locating the group at a display index and moving to adjacent groups.
- [x] Recalculate group sizes and display boundaries after additions/removals by rebuilding the mapping; add regression coverage.
- [x] Add `prepareQuizForLiveRoom` to produce a non-mutating host-side snapshot with ordered questions, answer/evaluation fields, group metadata and source/display maps.
- [x] Reject branching/logic quizzes from live preparation because live participants require a common deterministic sequence.
- [ ] Wire preparation to a secure authenticated room-creation API and persistent room schema.
- [ ] Add `/quiz/live` room management and `/quiz/live/[roomId]` session workspaces with separate host and participant projections.
- [ ] Add a Go Live action to eligible quiz cards; hide it for branched quizzes and templates.
- [ ] Complete server-authoritative answer/reveal/seen/advance flows, realtime events, leaderboard, reactions and feature-request controls.

### Dedicated Quiz Live workspace

- [x] Add a separate `/quiz/live` preparation workspace instead of expanding the main Quiz management page.
- [x] Add a Go Live action to synchronized, non-template, non-branched quiz cards; branched assessments do not receive the action.
- [x] Verify signed-in quiz ownership and synced state before preparing the live snapshot.
- [x] Preview the common grouped question sequence and initial timer/reveal/advance settings.
- [ ] Persist room configuration and create room IDs through an authenticated server API; the Create live room action remains intentionally disabled until that secure backend is ready.
- [ ] Implement `/quiz/live/[roomId]` with distinct host and participant interfaces.

- [x] Extract the generic index mapping engine into its own `packages/index-mapping` package with independent metadata, README and TypeScript declaration build configuration.
- [x] Keep `@ping-world/core/index-mapping` as a compatibility facade and add the monorepo TypeScript path for `@ping-world/index-mapping`.
- [ ] Complete standalone package build, API/license review and npm release preparation before making it public.

- [x] Add independent package build and regression-test scripts, and include the standalone engine test suite in the repository-wide `npm test` command.

### Live quiz participation engine

- [x] Add bounded, server-time answer submission with current-question and active-membership validation.
- [x] Add idempotent submission handling and opt-in answer revision support with revision counters.
- [x] Add reveal-gated, unique answer-seen acknowledgements.
- [x] Derive answered/seen progress from active room membership rather than client-supplied counts.
- [x] Add payload-size bounds and regression tests for stale questions, late answers, inactive participants, duplicate submissions and seen acknowledgement lifecycle.
- [ ] Persist participation state and score projections transactionally in the live room database schema.
- [ ] Connect the pure participation engine to authenticated answer/seen API routes and private Broadcast events.

- [x] Add a phase-aware live automation decision helper for timer/all-answered reveal and all-seen/delayed advance policies; host-only policies never auto-transition.
- [x] Test that automatic transitions are phase-specific and never progress lobby, paused or finished rooms.
- [ ] Run the latest full CI suite after the automation-policy additions.

- [x] Add host-triggered early finish and cancellation transitions to the live room runtime, including terminal-state guards and sequence increments.
- [x] Ensure cancellation never reveals the current answer and clears active timer state.
- [x] Add lifecycle regression tests for lobby and active-room cancellation plus early finish.

- [x] Reuse the existing shared quiz answer evaluator for live scoring rather than introducing a second grading implementation.
- [x] Support weighted checkbox scoring and preserve manual-review status for answer types without a usable answer key.
- [x] Add regression tests for multiple-choice, weighted checkbox and ungraded free-response behavior.
- [ ] Connect live grading to persisted participant submissions and transactional leaderboard updates.

### Live quiz privacy projections

- [x] Add a participant-safe question projector that explicitly allowlists visible question and option fields.
- [x] Strip answer keys, explanations, branch routing, hidden options and scoring metadata from participant question views.
- [x] Add a separate answer reveal projector that requires the authoritative room phase to be `reveal`.
- [x] Add regression tests proving secret fields are not copied into participant projections.
- [ ] Wire the projection helpers into the authenticated room snapshot and answer-reveal APIs.

### Quiz builder group ordering controls

- [x] Wire the existing generic-backed `moveQuizCategory` operation to visible up/down controls in each group header.
- [x] Disable movement at the first/last group boundaries and preserve the selected question by stable ID after a group move.
- [ ] Validate the group controls in browser E2E across desktop and mobile widths.

### Stable grouped indices during live edits

- [x] Add a grouped question-order projection to the live-edit reducer using the generic index mapping engine.
- [x] Track the active question by stable ID and recalculate its display index after additions, removals and category-changing edits.
- [x] Apply active/completed/future edit restrictions using display order, not raw source-array indices.
- [x] Add regression coverage for interleaved groups, source/display mappings and cursor stability when question grouping changes.
- [ ] Wire the live-edit reducer into persistent host edit APIs and ensure the room runtime sequence and current question ID are committed in the same transaction.

- [x] Add a live editable-state initializer that validates 1–500 uniquely identified questions, records initial revisions/history and chooses the first grouped question by stable ID.
- [x] Validate question IDs, types and text at initialization.
- [x] Add tests for grouped initial ordering, revision history and invalid collections.

### Normal quiz group navigation

- [x] Add group navigation controls to the normal question-by-question taker for non-branched, non-scroll assessments.
- [x] Show per-group answered progress and use the shared mapping for group start/end positions.
- [x] Permit returning only to groups already reached, respect `canGoBack`, and restore the selected question's saved answer state by stable question ID.
- [ ] Validate group navigation and answer restoration in browser E2E, including mobile widths, legacy interleaved groups and offline draft resume.

- [x] Deep-copy JSON-backed question content into the prepared live snapshot and reject non-serializable question data, keeping the source quiz isolated from live edits.
- [x] Add a mutation-isolation regression test.

### Stable runtime cursor for live grouped order

- [x] Track `currentQuestionId` in the live runtime alongside its current display index.
- [x] Accept a stable question ID order in runtime timing configuration and validate uniqueness/count alignment.
- [x] Reconcile the runtime cursor after group/order changes without changing the active question or timer deadline.
- [x] Reject invalid order changes and attempts to remove the active question.
- [ ] Integrate this reconciliation into the same transaction as persisted host edits and room sequence updates.

### Live feature adapter gating

- [x] Gate initial room feature flags against a server-supplied installed-adapter set.
- [x] Reject chat/audio activation until their adapters are actually installed; keep both disabled by default.
- [x] Test default rejection and explicit server capability enablement.
- [ ] Add the chat adapter only after moderation, retention and private room authorization are implemented; audio remains a reserved WebRTC/SFU capability.

### Live Rooms navigation

- [x] Add a dedicated Live Rooms entry point in the Quiz toolbar.
- [x] Provide an empty-state hub when `/quiz/live` is opened without a selected quiz.
- [x] Direct eligible quiz cards into the same workspace with the selected quiz ID.
- [ ] Populate the hub with persisted active/recent rooms after room storage APIs are implemented.

- [x] Align the Live Room setup timer range with the authoritative runtime/configuration limit (5–600 seconds, or blank for untimed).

### Live Room API contracts

- [x] Define create/join request contracts and participant answer/seen request contracts.
- [x] Define separate host and participant snapshot contracts, including explicit host-only question content and participant-safe question/reveal projections.
- [x] Define a shared leaderboard projection contract for participant snapshots.
- [ ] Implement authenticated API routes and persistence adapters against these contracts.

- [x] Tighten capability gating so participant reactions remain disabled until a real realtime adapter is installed; do not treat the policy helper alone as a shipped feature.
- [x] Disable the reactions control in the initial setup workspace and explain the adapter dependency.
- [x] Add tests proving reactions cannot be enabled without a server-supplied capability.

### Grouped question navigation and scoring parity

- [x] Add regression coverage for rebuilding source/display maps after grouped questions are inserted or removed.
- [x] Add regression coverage for moving between groups while restoring the selected question by stable ID.
- [x] Keep the normal taker and live-room preparation on the same generic group projection, preserving within-group order.
- [x] Align live answer scoring with the full shared Quiz scoring engine, including option weights, checkbox partial credit, uploads and server-resolved piped input.
- [ ] Validate normal and live question navigation in browser E2E, including restored drafts, branch navigation and group edits.
- [ ] Persist live-room state and expose these engines through authenticated APIs before building the dedicated Live Room subpage.

### Stable persisted question group order

- [x] Add optional `questionGroupOrder` to the shared Quiz contract.
- [x] Add a reusable group-order resolver and move operation to the Quiz adapter.
- [x] Teach the generic mapping engine to preserve standalone slots while honoring explicit group order.
- [x] Persist group order from the Quiz builder and use it in the normal taker and live-room preparation.
- [x] Add regression tests for removing a group's first question, explicit group reordering and movement when source first-seen order differs from persisted order.
- [ ] Validate group order persistence through cloud save/restore and browser E2E.


### Quiz attempt sequence and branch-scoring hardening — 2026-12-26

- [x] Validate attempt-start order on the server as a complete permutation: no omitted, duplicate or unknown question IDs.
- [x] Enforce contiguous grouped questions and persisted group order; reject a client-supplied sequence that splits a group or reorders groups.
- [x] Preserve supported randomization while validating its boundaries; when randomization is disabled, require the exact canonical group/standalone sequence.
- [x] Derive logic-question exclusions for final scoring from immutable attempt question snapshots, preventing later edits to the current quiz from changing the attempt denominator.
- [x] Expand branch replay regression coverage for conditional option routes, false fallbacks, logic questions, category routes, abandoned branches, explicit end routes and loop protection.
- [x] Quiz attempt order is capped consistently at 500 questions across server validation, visited-ID tracking and branch history.
- [x] Progress saves and attempt recovery must retain the exact server-owned question sequence created at attempt start; clients cannot shorten, duplicate or reorder it later.
- [x] Normal single-question quiz taking preserves the active answer before group navigation; group jumping remains disabled for branched, scroll and form flows where it could disrupt progression.
- [x] Quiz quality workflow run 51992735819 on code commit ae366eda38f42a9c360a923b8b03c28fd0bce608: npm test passed (223 core tests, 36 platform-web tests, 5 config tests, 5 index-mapping tests; 269 total), and npm run typecheck passed.
- [x] The standalone index-mapping package build, 5 package tests and scoped npm pack dry-run passed. The tarball preview contains the ESM bundle, TypeScript declarations, source files and README; package is prepared but not published.
- [x] Platform client workflow run 51992735832 on code commit ae366eda38f42a9c360a923b8b03c28fd0bce608 passed: root Next.js typecheck, tests and production build; desktop typecheck, static export, core/platform/config tests and Tauri native-host check; mobile Expo compatibility and typecheck.
- [ ] Add database-backed API integration tests for attempt creation and final submission, including hostile sequence tampering and concurrent answer updates.


## Reusable package readiness

- [x] Add `@ping-world/security` as a domain-neutral TypeScript package with adapter registration, ordered policy evaluation, bounded event history, lifecycle cleanup and explicit session isolation.
- [x] Add security runtime tests for adapter failure isolation, duplicate registration, bounded event history, policy failures/timeouts, shutdown cancellation and late adapter cleanup.
- [x] Include the security package build, tests and npm pack dry-run in the root test pipeline.
- [ ] Confirm the latest GitHub Actions run after the final Navigo and security changes; do not treat package readiness as release-ready until all checks pass.
- [ ] Complete Navigo route matching, URL edge-case, adapter lifecycle, navigation concurrency, history restoration and SSR isolation audits before migrating remaining legacy application navigation.
- [ ] Validate both packages from a clean external consumer project and inspect the final npm tarballs before publishing.


## 2026-12-28 — Navigo application adoption and Quiz integrity

### Navigo application migration

- [x] Replace all application-source `next/link` imports with `NavigoLink`. Same-tab internal links pass through Navigo by default. External HTTP(S) links require the explicit `external` prop; downloads, modified clicks, explicit new-window targets, mail/telephone actions and fragment-only anchors preserve native browser semantics.
- [x] Add `useNavigoRouter()` as the Next App Router-compatible facade. `push`, `replace`, guarded `back`/`forward`, `refresh` and `prefetch` actions go through Navigo and its active adapter.
- [x] Expand the core URL resolver to classify safe internal and external HTTP(S) targets. Global hooks apply to explicitly opted-in external navigation; internal route rules do not leak across origins. External links always use adapter hard-navigation and never SPA push/replace.
- [x] Add `createRouterAdapter` / `createMappedRouterAdapter` for framework-neutral host integration, with URL reading, push/replace, external hard navigation, soft/hard refresh, prefetch, transient state, native back/forward, location subscription and adapter disposal callbacks. A custom adapter can replace the Next adapter at runtime or be supplied to `NavigoProvider`.
- [x] Add guarded forward history so `useNavigoRouter().forward()` does not bypass route policies.
- [x] Add adapter-owned `pushState`, `replaceState`, `historyBack` and `historyForward` APIs for transient same-route state, plus a distinct hard-document refresh. Migrate quiz-builder/active-assessment markers, file-viewer overlay history, game tournament query navigation, encryption tab updates, service-worker reloads, quiz refreshes, payment checkout, OAuth redirects and not-found back navigation away from direct feature-level browser/router calls.
- [x] Add regression coverage for external URL classification, credential/scheme/path rejection, hard-navigation delegation, no SPA dispatch for external links, guarded forward history, refresh and prefetch actions.
- [x] Preserve both Next route prefetch and the compatibility prefetch hint from `NavigoLink`.
- [x] Add `verify:navigo-links` to the root test pipeline. It rejects new `next/link` imports, direct `useRouter` imports, raw internal anchors and feature-level browser location/history mutations outside the Navigo integration.
- [x] Platform client workflow [`52291960253`](https://github.com/qal-technologies/ping-world/actions/runs/52291960253) passed on commit `6987473d5efb61c2366fb6fefe37e13aa64b9457`: web typecheck, full tests and production build; desktop Next.js typecheck/static export, core/platform/config tests and Tauri native-host check; mobile Expo compatibility and typecheck.
- [x] Quiz quality workflow [`52291960271`](https://github.com/qal-technologies/ping-world/actions/runs/52291960271) passed: full root tests and application typecheck.
- [ ] Complete browser E2E coverage for guarded internal/external transitions, external redirects, login return paths, back/forward restoration, query/hash navigation, modified clicks, downloads, new-tab semantics and adapter replacement.
- [ ] Validate the package from a clean external consumer project and inspect npm tarballs before publishing. The compatibility facade remains in place for legacy behavior that has not yet been retired.

### Quiz integrity and server-authoritative submission

- [x] Add a browser security adapter in `@ping-world/platform-web` for visibility, focus, clipboard, context-menu, text-selection, page lifecycle and fullscreen signals. It reports event metadata only and never reads clipboard or page content.
- [x] Integrate `SecurityEngine` into the public Quiz taker when security enforcement is enabled; ignore file-picker focus changes, coalesce related blur/visibility events, and dispose listeners with the attempt lifecycle.
- [x] Make the security notice explicit that browser controls are best-effort and cannot reliably detect screenshots or external capture. The current enforcement policy warns on the first distinct focus change and submits after the second; configurable security levels and native adapters remain future work.
- [x] Extract `resolveVerifiedQuizPath` and `mergeAttemptQuestionSnapshots` into `@ping-world/core`. Branching attempts replay the frozen attempt order using server-stored answers rather than trusting client visited IDs.
- [x] Keep abandoned-branch answers out of the scoring path, preserve original snapshots when questions are edited or removed, and use frozen attempt questions for piped-answer scoring.
- [x] Add regression tests for forged/unknown visited IDs, stale branch paths, all-question layouts, conditional branches using participant details, and edited/deleted question snapshots.
- [x] Normalize legacy quiz custom URL values consistently and serialize structured export values instead of allowing `[object Object]` output.
- [x] Quiz quality workflow `52284442742` passed on commit `a7a2ffee60d0423ffac0b5204919a77aab11d9dd`: root tests and application typecheck.
- [ ] Add database-backed API integration tests for attempt creation, progress saves and final submission, including concurrent updates and hostile payloads.
- [ ] Complete browser E2E coverage for authoring, respondent flows, draft recovery, branching/piping, exports, uploads, accessibility and manual grading.
- [ ] Add explicit Standard/Controlled/Proctored policies and platform-native security adapters only where the host OS exposes reliable capabilities.



## Main-branch reconciliation and newly requested work — 2 January 2027

- [x] Compared main with platforms-integration from merge base baf50384c7556ee86672884b99d6c428883c3bc4. Main contained two unique commits; platforms-integration contained 42 unique commits at comparison time. The active development branch remains platforms-integration; no development branch exists.
- [x] Reconciled main's lucide-react and motion dependency updates and synchronized package-lock.json. Preserved the platform branch's Node engine range (>=24.3.0 <25) rather than silently changing CI runtime selection.
- [x] Verified the platform branch already has grouped/searchable Select primitives and the local PDF.js worker/resources; retained the typed ToolsClient callback rather than copying main's any type.
- [x] Validated reconciled dependencies, logo profile changes and all platform clients. Platform client checks passed in run 53281187407 (root typecheck, full npm test, production Next.js build, desktop renderer/static export and Tauri host, mobile Expo compatibility). Dependency lock refresh and its root/desktop/mobile/Tauri validations passed in run 53282494066; the workflow successfully rebased and committed refreshed lockfiles at f97d96b15887cd0553b1a6890ab5076d7a83cbad.
- [ ] Website simplification, conditional rendering/loading states, compact UI, remaining native-control audit, grouped Select trigger labels, complete theme-state coverage and logo colour refinement are tracked in WHATS_REMAINING.md.
- [ ] Media export-size optimization, first-party archive/compression, multi-media editing/session recovery, platform-specific tool catalogues and device capability assessment are tracked in WHATS_REMAINING.md and WHATS_REMAINING_02.md.
- [ ] Research current external UX/accessibility/platform sources before major design and implementation decisions; record references when they materially inform the solution.

- [x] Hardened dependency-lock refresh publishing with auto-stash rebase and retry so generated lockfiles can be pushed safely when other branch work lands during validation. Run 53282494066 completed successfully.

## Expanded product checklist and architecture review — 2 January 2027

The user's 85-point checklist has been preserved in [What's Remaining — Part 3](./WHATS_REMAINING_03.md), linked from the canonical [What's Remaining index](./WHATS_REMAINING.md) and the plain-text pointer. No Part 3 feature is marked complete merely because an existing foundation or placeholder exists. Implementation is intentionally staged by dependency.

### Feasibility and architecture findings

- **Shared context engine: feasible.** Implement a framework-neutral typed store with namespaces and scoped selectors, then provide thin React/React Native subscriptions. React Context can inject the store/provider; it should not be the single high-frequency global value. The engine must isolate SSR requests and account scopes, and it must clear/cancel state on account switches. React documents `useSyncExternalStore` for integrating React with an external store: https://react.dev/reference/react/useSyncExternalStore
- **One context does not mean one giant object.** Namespaces such as `.auth`, `.quiz`, `.anon`, `.settings`, `.composer`, `.media` and `.billing` should be typed projections over one scoped store. Large binaries and secrets remain outside it; server authorization is not delegated to context selectors.
- **Authentication and account linking:** Supabase supports email, phone and OAuth identities, including Google and Apple. Identity linking needs verification and anti-takeover safeguards; provider login does not prove employment/company affiliation. References: https://supabase.com/docs/guides/auth and https://supabase.com/docs/guides/auth/identities
- **SSR and API security:** Next.js guidance requires authorization inside Server Actions and Route Handlers because they are directly callable endpoints. Centralize sensitive reads/writes in a server-side data access layer and re-check resource ownership on every operation. References: https://nextjs.org/docs/app/guides/data-security and https://nextjs.org/docs/app/guides/authentication
- **Offline entitlements:** a signed, account-bound, time-limited entitlement snapshot can support bounded offline use. A local clock or local expiry marker is not authoritative and cannot guarantee enforcement on a compromised/offline device. Server reconciliation is mandatory when online.
- **Client integrity:** signed desktop/mobile packages, signed config manifests and tamper detection can raise the cost of modification, but source/config shipped to a device cannot be made impossible to inspect or copy. Keep secrets, pricing authority and sensitive gates on the server.
- **Verification badges:** OAuth identity and display-name similarity are not proof of company affiliation. A separate verification programme needs acceptable evidence, review, audit, revocation, appeals and minimal retention.
- **Email existence:** do not create a public endpoint that reveals whether an email is registered or deliverable. Use generic responses and provider-controlled verification; a reliable pre-account mailbox existence guarantee is not available.
- **Accessibility:** use WCAG 2.2 AA as the baseline, with audits for focus visibility/not-obscured, reflow/text spacing, contrast, non-colour status, keyboard use, target sizing and alternatives to dragging/motion. Reference: https://www.w3.org/TR/WCAG22/ and https://www.w3.org/WAI/WCAG22/quickref/
- **Legal/privacy:** Nigeria's Data Protection Act 2023 requires clear pre-collection information including controller identity, lawful basis, purposes, recipients, data-subject rights, retention and complaint route; high-risk processing may require a DPIA. References: https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf and https://ndpc.gov.ng/ . Final notices must be based on the actual data-flow and retention audit and reviewed by qualified counsel/privacy professionals. No legal page has been drafted or claimed legally sufficient at this stage.

### Dependency and delivery constraints

- The first implementation tranche should be account-scoped context/data isolation, capability/tool contracts, security/data-access boundaries, accessibility/feedback contracts and config/theme source-of-truth cleanup.
- Animation/gesture adapters, branded loaders, icons, camera/media handoff and tool integrations depend on stable contracts and accessibility/performance policy.
- Authentication identity linking, billing, pricing, subscriptions, expiry and the future token ledger depend on server-side account/entitlement models, webhook verification, audit trails and retention policies.
- Assessment route changes require backwards-compatible Navigo redirects and route/catalogue/docs updates; never break existing `/quiz` links.
- Legal pages, tool descriptions and platform availability statements are deliberately last. They must reflect audited implementation and actual service/provider behavior, not planned features.
- No feature in Part 3 has been implemented by this documentation pass. The existing foundations listed earlier in this document remain available for incremental reuse, but each new feature still needs its own implementation and validation evidence.

### Research sources consulted

- React external-store integration: https://react.dev/reference/react/useSyncExternalStore
- Next.js authentication and data security: https://nextjs.org/docs/app/guides/authentication and https://nextjs.org/docs/app/guides/data-security
- Supabase Auth and identity linking: https://supabase.com/docs/guides/auth and https://supabase.com/docs/guides/auth/identities
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- OWASP Passkey Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html
- Nigeria Data Protection Act 2023 / NDPC: https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf and https://ndpc.gov.ng/


## Shared context engine and Composer account-scope pass — 2 January 2027

### Implemented

- Added `packages/core/src/contextStore.ts`, a framework-neutral typed scoped store with explicit scope IDs, namespace snapshots/subscriptions, synchronous multi-namespace transactions, rollback on thrown transaction mutators, versioning, namespace clearing and deterministic disposal.
- Exported the engine from the core barrel and package subpath `@ping-world/core/context-store`.
- Added core regression coverage for separate account scopes, namespace-specific listeners, atomic multi-namespace commits, stable-value no-op behavior, namespace clearing, failed transaction rollback, disposal and scoped-key validation.
- Updated Composer persistence so the base draft and privacy-acceptance flag are keyed using `createScopedStorageKey(createAccountScopeId(userId), ...)`. The provider is keyed by the active account scope and therefore remounts its reducer on account changes. The old unscoped draft key is intentionally not loaded because its owner cannot be established safely.

### Deliberate remaining work

- Composer still uses its own React Context and reducer. It has not yet been migrated into the shared store.
- Composer's media state contains browser `File` references; isolate media/file handles behind platform-owned opaque references before moving the full Composer state into a cross-platform store.
- React/React Native `useSyncExternalStore` bindings, SSR request-scoped provider integration, schema versions/migrations, middleware, richer event contracts and the remaining application namespaces are not implemented yet.
- HybridStorage account-isolation hardening has progressed: IndexedDB primitives are separated into `src/lib/storage-cache.ts`; pure owner-generation and queue-key contracts live in `packages/core/src/storageOwner.ts`; async sync, push, queue flush, attempt/response, count, delete and cache-cleanup paths capture owner generations and reject stale A→B→A work; quiz completion markers now use owner-scoped IndexedDB values. The compatibility facade still has a module-level active-owner selector, and full multi-tab, legacy-store, guest-scope and end-to-end IndexedDB race coverage remains open. Do not claim complete multi-account isolation until those checks are finished.
- The legacy unscoped Composer draft/privacy keys are ignored, not migrated. A separate cleanup decision is still required because their original account ownership cannot be recovered.

### Validation evidence

- Context engine proof-of-concept run: [GitHub Actions 53301092785](https://github.com/qal-technologies/ping-world/actions/runs/53301092785) — success. Root TypeScript, full root tests, Next.js production build, desktop renderer/static export, shared core/platform/config tests, Tauri native host check and Expo compatibility/typecheck passed.
- Composer account-scoping run: [GitHub Actions 53301420958](https://github.com/qal-technologies/ping-world/actions/runs/53301420958) — success. Root TypeScript, full root tests, Next.js production build, desktop renderer/static export, shared core/platform/config tests, Tauri native host check and Expo compatibility/typecheck passed.
- HybridStorage owner-scope run: [GitHub Actions 53312875696](https://github.com/qal-technologies/ping-world/actions/runs/53312875696) — success. Root typecheck/tests/Next.js production build, desktop renderer/static export/shared tests/Tauri native host check and mobile Expo compatibility/typecheck passed.
- Storage owner/lint run: [GitHub Actions 53312875697](https://github.com/qal-technologies/ping-world/actions/runs/53312875697) — success. Full root tests, targeted lint for the owner-scope module/tests and storage facade, and root TypeScript passed.
- Validated Composer code commit: `8c99d125fdadd77b60cc8120daa133c06b55fa06`.
