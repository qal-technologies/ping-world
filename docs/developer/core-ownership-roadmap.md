# Ping World Core Ownership & Dependency Migration

## Goal

Move product-specific processing, algorithms, file handling and interaction logic into first-party Ping World packages. This gives the team direct control over behavior, compatibility, performance, accessibility and platform adaptation.

This is a gradual replacement programme, not a mass dependency removal. Keep Next.js, React, Expo, Tauri, TypeScript and infrastructure clients as platform foundations unless there is a separate architectural reason to change them.

## Ownership boundary

First-party code can be owned and maintained by Ping World. Third-party libraries remain governed by their own licences, and standards, file formats, fonts, codecs and trademarks retain their respective terms. A first-party implementation must be independently written against public specifications and test fixtures; do not copy upstream implementation code and relabel it.

Before removing any dependency:
1. Record the exact installed version and resolved licence from the lockfile/package metadata.
2. Identify every import, dynamic import, worker, copied asset and transitive dependency.
3. Define a stable first-party contract and compatibility fixtures.
4. Implement the replacement behind the contract while the old adapter remains available.
5. Compare behavior against real files and independent readers/writers.
6. Remove the dependency only after parity, security, accessibility and cross-platform tests pass.

## Current document and editor dependency map

| Area | Current implementation | Migration notes |
|---|---|---|
| PDF viewing/text extraction | `pdfjs-dist` with same-origin worker and local auxiliary assets | Keep the bundled fallback while a first-party parser/renderer is developed. Current package is Apache-2.0. |
| PDF generation | `jspdf` in text, image and quiz exports | Replace with a first-party page/layout model and PDF writer after font, pagination and Unicode coverage are tested. Current package is MIT. |
| PDF merge/edit | `pdf-lib` | Audit every operation and exact package licence before replacement. |
| ZIP/OOXML/EPUB packaging | `jszip` | A partial first-party range-based ZIP reader already exists in `src/lib/range-zip-reader.ts`, but JSZip remains the decompression and full-archive fallback. JSZip is dual-licensed MIT/GPLv3; preserve the selected licence notices and review the exact installed package. |
| Word preview | `docx-preview` | Replace with a first-party OOXML document model and renderer; verify the exact package and transitive licences before redistribution. |
| PowerPoint preview | `@office-kit/pptx` and `@office-kit/pptx-preview` | Current package metadata identifies MIT licensing. Use ECMA-376/Open XML compatibility fixtures for an independent replacement. |
| Rich text editing | Tiptap extensions and React bindings | Keep the editor UI adapter separate from the first-party document model, commands, serialization and history. Replace incrementally rather than rebuilding the entire editing surface at once. |
| Canvas/image composition | Fabric and HTML-to-canvas tooling | Build first-party scene, transform, layer and export contracts; retain platform canvas APIs as render targets. |

This inventory is a starting point, not a complete licence opinion. The full dependency tree and embedded assets still require an exact-version audit before any public redistribution.

## First-party package boundaries

- `@ping-world/core`: pure shared algorithms, validation, calculation, data transformation and domain contracts.
- `@ping-world/archive-core` (planned): ZIP central-directory parsing, safe entry paths, CRC validation, streaming reads/writes, DEFLATE adapter contracts and archive limits.
- `@ping-world/document-core` (planned): document format detection, normalized document model, OOXML relationships, text/style/table models and conversion contracts.
- `@ping-world/pdf-core` (planned): PDF object model, parser, cross-reference handling, page tree, fonts, text layout, rendering and writer. Keep it separate because PDF compatibility is a substantial standards project.
- Platform adapters: browser, desktop and mobile file access, worker scheduling, storage and rendering. Shared packages must not depend on framework or platform globals.

## Active remaining-work tracker

The implementation checklist is maintained in [What's Remaining](../platforms/WHATS_REMAINING.md), with the detailed continuation in [Part 2](../platforms/WHATS_REMAINING_02.md). The calculation engine is already a shared core implementation; the next stage is broader test coverage and integrations rather than a duplicate implementation.

## Migration sequence

### 1. Shared calculation engine — started

Implemented in `packages/core/src/calculationEngine.ts`:
- Bounded parser; no `eval`, `Function` or arbitrary JavaScript execution.
- Arithmetic precedence, exponentiation, variables, constants and allowlisted mathematical functions.
- Calculator compatibility helper delegates to the shared engine.
- Quiz `@eval:{...}` arithmetic delegates to the same engine.

### 2. Archive and file foundation — next

- Extract ZIP metadata parsing into a tested pure package.
- Add file-signature detection instead of trusting extensions or MIME labels.
- Enforce compressed/uncompressed size, entry count, path traversal, encryption and malformed-header limits.
- Add streaming and cancellation contracts.
- Implement ZIP writing and DEFLATE only after browser, Tauri and React Native compatibility is proven.

### 3. Office Open XML

- Build shared models for DOCX paragraphs, runs, styles, tables, images and relationships.
- Add XLSX workbook, worksheet, shared-string, style, formula and cell-value support.
- Add PPTX presentation, slide, shape, theme, relationship and media support.
- Use real-world fixtures from independent office suites and round-trip tests.
- Preserve unsupported features rather than silently discarding them.

### 4. PDF

- Separate parsing, text extraction, page rendering, annotations, merge, image embedding and PDF generation.
- Validate cross-reference tables/streams, object streams, incremental updates, encryption boundaries and malformed input.
- Build font/subsetting and Unicode support before claiming high-fidelity output.
- Keep PDF.js as a local bundled fallback until the first-party renderer reaches measured compatibility.

### 5. Editor and media engines

- Move rich-text document state, commands, selection, undo/redo and serialization behind first-party contracts.
- Keep platform renderers and native controls as adapters.
- Build image/audio/video processing as bounded, cancellable local pipelines with progress and cleanup.

## Acceptance gates

A replacement is not complete until it has:
- Unit, property-based and malformed-input tests.
- Cross-platform typechecks and builds.
- Real-file fixtures and round-trip interoperability checks.
- Explicit size, memory, cancellation and cleanup limits.
- No silent uploads; local-first processing remains the default.
- Documented unsupported features and safe fallbacks.
- Verified licence and asset provenance.
- No user-facing claim that exceeds tested functionality.
