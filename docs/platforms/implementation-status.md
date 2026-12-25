# Platform Integration — Implementation Status

## Active branch

`platforms-integration`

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
- [x] Serializable cross-platform tool catalogue.
- [x] Curated tool relationships and shared recommendation ranking by curated links, category, tag and keyword similarity.
- [x] Web recommendation section automatically appended to catalogue-matched tool routes.
- [x] Opt-in Web Audio feedback with trusted-gesture unlock; browser/desktop haptics are feature-detected and mobile uses React Native vibration.
- [x] Browser/WebView local storage and versioned preferences adapters for lightweight, non-secret state.
- [x] Mobile AsyncStorage and preference adapters.
- [x] Tauri 2 desktop shell with least-privilege base capabilities.
- [x] Replaced the Vite renderer with a dedicated Next.js App Router static-export renderer; fresh typecheck/build validation is pending.
- [x] Expo / React Native mobile shell with safe-area-aware navigation and adaptive grid density.
- [x] Desktop keyboard search shortcut and Escape-to-close behavior.
- [x] Offline desktop font fallback and navigation/search accessibility semantics.
- [x] GitHub Actions validation for all three clients, including Tauri native host compilation.

## Latest GitHub Actions validation

The latest platform foundation changes are being validated by GitHub Actions. Do not treat the Next.js desktop renderer migration or latest API hardening as passed until the current run completes.

- [x] Root Next.js production build.
- [ ] Desktop Next.js typecheck and static export (validation pending after renderer migration).
- [x] Shared-core regression tests.
- [x] Expo SDK dependency compatibility check.
- [x] Mobile TypeScript check.
- [x] Tauri icon generation.
- [x] Tauri native host compile check.

Vercel currently reports a build-rate-limit status for new branch commits. This is a deployment-provider limit; the GitHub Actions root production build is the independent web build check. Re-check Vercel after its build quota becomes available.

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

- [x] Centralize website SEO, locale, theme colour, logo, manifest and application-description metadata in `packages/config/product.json`; the web root layout consumes this configuration directly.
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
- [x] Generate the web app manifest from `packages/config/product.json` and remove the duplicated static manifest.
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
