# What's Remaining — Active Product & Platform Backlog

**Last reconciled:** 2 January 2027  
**Branch:** `platforms-integration`  
**Canonical implementation history:** [Implementation status](./implementation-status.md)  
**Continuations:** [Part 2 — First-party core ownership](./WHATS_REMAINING_02.md) · [Part 3 — Product foundations, accounts, security & tool expansion](./WHATS_REMAINING_03.md)

This is the active, deduplicated backlog. It consolidates the open items in the implementation-status document and adds the product requirements raised during ongoing Ping World reviews. A checkbox is closed only after implementation and relevant validation; a UI stub or a planned adapter is not completion.

## Priority order

1. Finish and validate the shared foundations (Navigo, theming, calculation and export correctness).
2. Complete the Quiz authoring and respondent experience, then secure and ship Live Rooms.
3. Improve Media and AnonLink to reliable production workflows.
4. Finish web tool quality and cross-platform readiness.
5. Replace product-specific third-party processing dependencies with independently implemented Ping World engines, one format/workflow at a time.

## Current implementation pass — 2 January 2027

- [x] Add the framework-neutral scoped context-store proof of concept in `packages/core`, including regression tests and package exports.
- [x] Scope Composer's local draft and privacy-acceptance persistence to the active account and reset its reducer provider on account changes.
- [ ] Complete the React/React Native store bindings and migrate Composer into the shared context after its browser media handles are separated.
- [ ] Finish the wider account-isolation audit across IndexedDB, localStorage, session queues, auth changes and asynchronous writes.
- [x] Validate the context engine and Composer account-scope commits with full platform client CI. Evidence: [run 53301092785](https://github.com/qal-technologies/ping-world/actions/runs/53301092785) and [run 53301420958](https://github.com/qal-technologies/ping-world/actions/runs/53301420958).

---

## 1. Navigo — global navigation foundation

### API and safety
- [ ] Run the complete Navigo package, root web typecheck, lint and production build after the explicit external opt-in change.
- [ ] Add browser E2E tests for internal and external transitions, external redirect attempts, blocked destinations, query/hash handling, login return paths, back/forward restoration, modified clicks, downloads, new-tab behavior and adapter replacement.
- [x] Align every external entry point on one contract: external HTTP(S) is rejected by default; each programmatic call must pass `external: true`, and `NavigoLink` uses its `external` prop; opted-in external destinations use hard navigation, never SPA push/replace.
- [ ] Verify custom adapter lifecycle, cancellation, timeout behavior, stale route commits, SSR isolation and safe disposal/replacement.
- [ ] Audit route matching, basePath handling, malformed URLs, URL normalization, redirect loops, persisted history restoration and concurrent navigation.
- [x] Complete the app-wide migration: application route links use `NavigoLink`, programmatic route actions use `useNavigoRouter` / the Navigo facade, and transient history actions use Navigo's adapter APIs. The root `verify:navigo-links` guard prevents regressions; native download, fragment, mail, telephone and new-tab actions remain native.
- [ ] Validate the package from a clean external consumer project and inspect the final npm tarball, exports, declarations, ESM/CJS compatibility and licence metadata.
- [ ] Prepare release/versioning and npm publication only after the consumer and browser E2E gates pass.

### Adapter coverage
- [ ] Add and validate first-party adapters/examples for React Router, Vue Router, SvelteKit, Angular and native shell navigation where those integrations are actually needed.
- [ ] Ensure adapter contracts cover push, replace, hard navigation, refresh, prefetch, committed-location subscription, back/forward and disposal without framework imports in core.
- [ ] Document framework-specific caveats, SSR behavior, scroll restoration and external-link opt-in.

## 2. Quiz — finish the normal assessment workflow first

### Builder and content
- [ ] Add matrix/grid question types with accessible keyboard and touch interaction.
- [ ] Add reusable question bank, templates and import/export mapping.
- [ ] Improve per-answer and per-question feedback, explanations and review modes.
- [ ] Complete autosave status, offline draft recovery, conflict handling and reliable resume across devices.
- [ ] Support partial submissions and clear multi-page/section navigation.
- [ ] Validate question ordering, grouping, branch/category navigation and progress indicators across desktop/mobile widths.
- [ ] Ensure question/media uploads, quiz exports and copied share URLs serialize correctly; fix any `[object Object]` output and add regression tests for every export/copy action.
- [ ] Complete response analytics, question performance, cohort comparisons and exportable reports.
- [ ] Complete manual grading/review for unkeyed written responses and clear grading audit history.

### Integrity and server authority
- [ ] Add adversarial API tests for tampered visited IDs, stale branch answers, edited quiz definitions, conditional/piped branch expressions and replayed requests.
- [ ] Add database-backed API integration tests for attempt creation, progress saves and final submission, including hostile payloads and concurrent answer updates.
- [ ] Complete browser E2E for authoring, respondent flows, draft recovery, branching/piping, uploads, exports, accessibility and manual grading.
- [ ] Add explicit Standard, Controlled and Proctored policy profiles; only expose platform security signals where the host platform reliably supports them.
- [ ] Verify screenshot/copy/paste/tab-leave signals are treated as best-effort telemetry, not guarantees or authorization boundaries.
- [ ] Validate scoring, answer deduplication, branch replay, upload ownership, attempt snapshots and server/client parity against hostile fixtures.

### Quiz Live Rooms
- [ ] Persist room lifecycle, immutable question snapshots, host/participant authorization, join codes and participant sessions.
- [ ] Persist room snapshots, question revisions, host edit idempotency keys and audit events transactionally.
- [ ] Add authenticated room APIs, room-scoped RLS and private realtime Broadcast/Presence authorization.
- [ ] Add reconnect, missed-event recovery, resync and idempotent event processing.
- [ ] Build the dedicated `/quiz/live` workspace and `/quiz/live/[roomId]` session page with distinct host and participant projections.
- [ ] Populate the Live Rooms hub with persisted active and recent rooms once room storage APIs are available.
- [ ] Build the live question renderer; preparation UI must not be mistaken for an active session.
- [ ] Connect eligible quiz-card Go Live actions to authenticated room creation; hide Go Live for branched assessments and templates.
- [ ] Implement answer submission, seen acknowledgement, host reveal/advance, participant progress, score aggregation, leaderboard and reactions.
- [ ] Add host live-edit controls and participant feature requests; preserve stable grouped indices and the runtime cursor during edits.
- [ ] Persist participation state and score projections transactionally; implement answer reset/regrade and rebuild the leaderboard after corrections.
- [ ] Integrate the shared index-mapping engine into normal quiz-taking and live question projection.
- [ ] Connect live grading to persisted submissions and transactional leaderboard updates.
- [ ] Wire privacy-safe projections into room snapshot and answer-reveal APIs.
- [ ] Add authenticated API integration tests and browser E2E for host and participant flows, group edits, navigation, answer restoration and reconnects.
- [ ] Add abuse, idempotency, concurrency, rate-limit and load tests.
- [ ] Add chat only after private authorization, moderation, retention and abuse controls are implemented.
- [ ] Treat WebRTC/SFU audio as a separate permissioned capability; it is not part of the first Live Room release.
- [ ] Complete package build, API/licence review and npm release preparation for any independently published live-room/ranking packages.

## 3. Media — editor and export quality

### Image
- [ ] Add non-destructive layers, masks, selection tools, adjustment layers and a complete undo/redo history.
- [ ] Add batch conversion and export with bounded concurrency, progress, cancellation and per-file failure reporting.
- [ ] Add visual regression and real-file fixtures for crop, transparency, colour-key, edge feathering, trim, flattening and export MIME correctness.
- [ ] Validate large images and memory-pressure behavior on mobile and desktop.

### Audio
- [ ] Add speed, pitch and beat controls with clear distinction between preview and rendered output.
- [ ] Add further codecs such as MP3/AAC only where a reliable browser/native encoder is available; never mislabel output extensions or MIME types.
- [ ] Add waveform/image-backed visualizer-to-video export with selectable aspect ratios, frame rate and bounded duration/output size.
- [ ] Ensure audio visualizer export has progress, cancellation, track/context cleanup, local-first processing and a safe fallback when MediaRecorder/WebCodecs are unavailable.
- [ ] Validate stereo preservation, fades, trims, batch segments and export compatibility on supported browsers/devices.

### Video
- [ ] Build timeline editing with split/merge, clip ordering, titles/overlays and audio tracks.
- [ ] Add an MP4/WebCodecs export path where supported, while retaining honest WebM fallback labels.
- [ ] Add bounded memory/output limits, cancellation, progress and cleanup for all render/export operations.
- [ ] Test large-file failures and export quality across desktop and mobile devices.

## 4. AnonLink and platform security

- [ ] Apply and verify removal of the unrestricted anonymous INSERT policy in the live Supabase project; code changes alone do not change production RLS.
- [ ] Replace the per-process anonymous rate limiter with a shared atomic store/RPC before public launch.
- [ ] Decide and implement per-message moderation/approval behavior for public boards, including owner-facing moderation UI if required.
- [ ] Add persistent abuse monitoring, throttling and idempotency tests for anonymous sends.
- [ ] Verify public boards only expose owner-approved messages and remain behind both owner visibility preference and trusted entitlement checks.
- [ ] Complete database-backed tests for inbox settings, read/delete actions, custom links, filters and recipient-scoped RLS.
- [ ] Validate custom URL resolution across public inbox and public board routes, including migration and collision cases.

## 5. Website, theming and Easter eggs

- [ ] Complete a route-by-route audit of real website functionality, placeholder content, dead links, responsive layouts, error states and accessibility.
- [ ] Verify every themed control—including sliders, range tracks, thumbs, focus/hover/disabled states, pickers and selection surfaces—uses the active semantic colour profile.
- [ ] Finish Ping World-themed custom pickers and browser/OS-like selection controls where feasible; retain native controls where accessibility, platform behavior or API limitations require them.
- [ ] Complete offline/PWA lifecycle behavior: cache versioning, update prompts, stale-cache recovery, offline fallback and safe exclusion of authenticated/private data.
- [ ] Verify owner-selected public themes remain isolated from each visitor's personal profile across every public page and platform.
- [ ] Keep profile-specific logo tints legible; particularly prevent blue/red saturation from obscuring the logo while preserving the White and Black profiles.
- [ ] Test colour contrast and visual consistency for every profile on light/dark surfaces and all interactive states.
- [ ] Restore the intentional double-click Easter egg and add a small set of discoverable-but-hidden site Easter eggs with reduced-motion and keyboard-accessible alternatives.
- [ ] Build the hidden developer profile route/experience with the approved biography, work details and URLs; keep it out of normal navigation/search indexing unless explicitly intended.
- [ ] Gradually migrate the public contact emphasis from WhatsApp to LinkedIn without breaking the existing WhatsApp destination until the transition is complete.
- [ ] Keep Easter eggs optional and non-blocking: no accidental activation during ordinary navigation, no inaccessible mouse-only interactions and no disruptive overlays.

## 6. Cross-platform release readiness

- [ ] Validate native audio feedback and capability reporting on physical Android/iOS devices.
- [ ] Complete full Tauri packaging and physical Android/iOS build/device validation.
- [ ] Validate the desktop static export inside a real Tauri WebView on each supported desktop OS.
- [ ] Run cross-platform smoke tests for navigation, settings, dialogs, feedback, file workflows and failure recovery.
- [ ] Test exports and media performance on physical Android/iOS devices and desktop browsers, including large-file cancellation and memory pressure.
- [ ] Keep catalogue readiness as planned until each native engine, UI and test set is complete.

## 7. Shared calculation engine

The shared engine already exists at `packages/core/src/calculationEngine.ts`; do not create a parallel parser.

- [ ] Expand property-based and adversarial parser tests for precedence, exponentiation, numeric bounds, deeply nested input, token limits and malformed expressions.
- [ ] Add reusable typed calculation contexts and domain-safe helper APIs for quiz evaluation, assessment scoring, finance/statistics and future tools.
- [ ] Document rounding, precision, units, error behavior and deterministic evaluation semantics.
- [ ] Audit all calculator and quiz `@eval` paths to ensure they call the same shared implementation.
- [ ] Add cross-platform parity tests so web, desktop and mobile evaluate identical expressions identically.
- [ ] Keep arbitrary JavaScript, `eval`, `Function` and untrusted function registration prohibited.

## 8. First-party Ping World core ownership

See [Part 2](./WHATS_REMAINING_02.md) for the full dependency replacement sequence. Keep platform foundations (Next.js, React, Expo, Tauri, TypeScript and infrastructure clients) unless there is a separate architectural reason to replace them.

- [ ] Complete exact-version dependency and transitive licence inventory before replacement.
- [ ] Implement archive/ZIP, Office Open XML, PDF and rich-text engines behind stable first-party contracts.
- [ ] Preserve independent interoperability fixtures and safe fallback adapters until measured parity is demonstrated.
- [ ] Remove third-party product-processing dependencies only after functional, security, accessibility, performance and cross-platform acceptance gates pass.

---

## Completion and file-management rules

- Close an item only when code, tests and relevant documentation are complete.
- Record the validating CI run or local command/output in the implementation-status document.
- Keep this file as the active consolidated list; move completed items to implementation history rather than deleting their evidence.
- When this file becomes unwieldy, create `WHATS_REMAINING_02.md`, then `WHATS_REMAINING_03.md`, and link the continuation at the top of this index. Do not silently truncate or overwrite earlier task history.
- `WHATS_REMAINING.txt` is a lightweight plain-text pointer; the Markdown files remain the canonical detailed checklist.


## 9. Website quality, theming and compact interaction patterns

- [ ] Unslope the website: remove AI-looking decorative additions, generic filler, unnecessary visual effects and add-ons; retain Ping World's established identity and purposeful product features.
- [ ] Audit every route and conditionally render sections, components and screens only when needed. Add loaders, Suspense boundaries, skeletons, progress indicators, empty states and error recovery where they improve real loading states.
- [ ] Reduce UI density: show only the controls and information required for the current task; place secondary/advanced actions behind deliberate disclosure, menus or contextual controls. Avoid nested cards and duplicate actions.
- [ ] Check current internet sources (websites, articles, posts, documentation, GitHub projects and user feedback) for up-to-date design patterns, accessibility guidance and platform APIs before major feature or UX decisions; record useful sources and distinguish inspiration from copied implementation.
- [ ] Audit remaining native inputs, selects, pickers and other controls; replace them with shared Ping World controls where appropriate while preserving native semantics for file, date, accessibility and platform-specific cases.
- [ ] Complete grouped options in the shared Select, including keyboard navigation and accessible group labels. Ensure controlled values resolve to the correct human-readable option title in the trigger, including async/late option loading and custom render values.
- [ ] Audit all theme profiles against every interactive control state: slider track/thumb/range, progress, checkbox, radio, select, input, focus, hover, active, disabled, validation and loading states.
- [x] Refine logo palette integration: preserve recognizable original colour details while reducing excessive hue/saturation and maintaining sufficient contrast against every theme profile. Blue/red and the other colour profiles now retain muted source colour; White/Black treatments remain unchanged.
- [ ] Restore the intentional double-click Easter egg and add a small set of discoverable-but-hidden, accessible Easter eggs without obstructing normal use.
- [ ] Add a hidden developer profile route with the owner's approved biography, work details, project links and contact URLs; keep it out of normal navigation/search indexing and protect any private details.
- [ ] Gradually change primary contact emphasis from WhatsApp to LinkedIn without breaking existing WhatsApp links or contact flows.

## 10. Media workflow, export size and device capability orchestration

- [ ] Profile image/audio/video export size. Avoid unnecessarily large output for small edits; preserve quality and metadata intentionally, and expose predictable format/quality controls when useful.
- [ ] Build a first-party archive/compression engine (WinRAR-like workflow, not a WinRAR dependency) for ZIP creation/extraction and supported compression methods, with streaming, progress, cancellation, CRC/integrity checks, safe path handling, decompression-bomb limits and large-file safeguards.
- [ ] Add media-aware optimization for image, audio, video and document exports, with format-aware quality settings, lossless defaults where appropriate, transparent-image preservation and size estimates before export.
- [ ] Support multiple simultaneous media selections and editing sessions on desktop and mobile, with bounded processing concurrency and platform-appropriate selection UI.
- [ ] Add a unified media palette/library: detect each selected item's type and capability, open the appropriate editor, and retain each item's independent edit state, undo history and export settings.
- [ ] Synchronize and resume each media edit session without silently discarding unsaved changes; add autosave/recovery, conflict handling, explicit close/discard confirmation and cleanup of temporary resources.
- [ ] Separate the tool catalogue and capability declarations for web, desktop and mobile so tools can be enabled, hidden or staged independently per platform.
- [ ] Create a shared device capability assessment engine using feature detection as the primary signal and OS/device/version metadata only as supplemental evidence. Map tools to required capabilities, supported version ranges, memory/storage and codec requirements.
- [ ] Provide deterministic capability outcomes (supported, unsupported, limited, unknown), reason codes and graceful fallbacks. Do not use invasive fingerprinting or treat user-agent strings as proof of capability.
- [ ] Add capability matrix tests for browser, desktop and mobile targets, including older devices, missing APIs, permission denial, low-memory conditions and unknown versions.

## 11. Main-branch reconciliation

- [x] Compare main and platforms-integration from their common ancestor before integrating; preserve the platform branch's additional work rather than replacing it with main.
- [x] Reconcile main's UI dependency version updates for lucide-react and motion and synchronize the root lockfile while preserving the platform branch's Node engine constraint.
- [x] Confirm the platform branch already contains the same grouped/searchable Select feature structure and the PDF.js local worker/resource setup. Keep its more strictly typed ToolsClient callback instead of copying main's any annotation.
- [x] Complete CI after reconciliation: lockfile refresh, root validation, desktop/shared package validation, mobile validation and Tauri native-host validation passed in run 53282494066; platform web/desktop/mobile checks including root typecheck, tests and production build passed in run 53281187407.
