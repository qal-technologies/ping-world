# What's Remaining — Part 2: First-Party Core Ownership & Expanded Tool Work

**Last reconciled:** 2 January 2027  
**Parent index:** [What's Remaining](./WHATS_REMAINING.md)

This continuation tracks the larger first-party engine programme and cross-tool work that should not be compressed into the main product backlog.

## 1. Archive and package foundation

- [ ] Create a first-party `@ping-world/archive-core` package with a documented archive entry model and adapter contracts.
- [ ] Implement ZIP central-directory and local-header parsing with bounds checks.
- [ ] Validate file signatures rather than trusting extensions or MIME labels.
- [ ] Reject unsafe paths, traversal, malformed headers, encrypted entries where unsupported and suspicious overlapping ranges.
- [ ] Enforce compressed/uncompressed size, entry-count, expansion-ratio and memory limits.
- [ ] Add CRC validation, streaming reads, cancellation, progress and cleanup.
- [ ] Implement ZIP writing and DEFLATE behind a tested capability adapter only after browser, Tauri and React Native compatibility is proven.
- [ ] Add malformed-file, property-based, fuzz and independent-reader/writer round-trip fixtures.
- [ ] Retire JSZip only after every active workflow has parity and its fallback is no longer needed.

## 2. Office Open XML engines

### Word / DOCX
- [ ] Create a first-party normalized document model for paragraphs, runs, styles, numbering, tables, headers/footers, images and relationships.
- [ ] Implement safe OOXML package parsing and relationship resolution through archive-core.
- [ ] Preserve unsupported content instead of silently discarding it.
- [ ] Implement document layout and preview with pagination, Unicode fonts, tables, images and accessibility semantics.
- [ ] Add DOCX export/round-trip fixtures from Microsoft Office and independent office suites.
- [ ] Retire docx-preview only after preview parity and malformed-file security tests pass.

### Excel / XLSX
- [ ] Add workbook, worksheet, shared-string, style, number-format, formula and cell-value models.
- [ ] Implement safe formula parsing/evaluation using the shared calculation engine where semantics match; document unsupported spreadsheet functions.
- [ ] Add sheet references, merged cells, dimensions, dates, named ranges and workbook relationships.
- [ ] Build import, preview, editing and export with preservation of unsupported records.
- [ ] Add real-world XLSX fixtures and round-trip interoperability tests before retiring JSZip or other spreadsheet libraries.

### PowerPoint / PPTX
- [ ] Add presentation, slide, shape, theme, master/layout, relationship and media models.
- [ ] Implement text layout, shape rendering, image placement and slide ordering.
- [ ] Preserve unknown OOXML nodes and unsupported effects.
- [ ] Add speaker notes and presentation metadata support where feasible.
- [ ] Validate with independent Office readers/writers before replacing @office-kit preview packages.

### Shared Office workflows
- [ ] Provide one first-party format-detection and document model layer, while keeping format-specific parsers separate.
- [ ] Add document preview, text extraction, metadata, safe conversion and export contracts.
- [ ] Add bounded processing, worker adapters, progress, cancellation and large-file safeguards.
- [ ] Keep all processing local unless a user explicitly selects a cloud workflow.
- [ ] Test across web, Tauri and Expo file adapters.

## 3. PDF engine

- [ ] Create a first-party `@ping-world/pdf-core` package separate from generic archive and document packages.
- [ ] Implement PDF lexical parsing, object model, cross-reference tables/streams, trailers, object streams and page tree traversal.
- [ ] Handle incremental updates and malformed/corrupt input safely.
- [ ] Add text extraction, page metadata and bounded page rendering.
- [ ] Build font mapping, Unicode text layout and font subsetting before claiming high-fidelity output.
- [ ] Add annotations, page rotation/crop, merge/split and image embedding incrementally.
- [ ] Build a first-party PDF writer and pagination/layout model for text, image and quiz exports.
- [ ] Define encryption/password boundaries explicitly; do not imply support for encrypted files until implemented and tested.
- [ ] Validate independent readers/writers, real-world fixtures, accessibility and large-file performance.
- [ ] Keep locally bundled PDF.js as a fallback until first-party parsing/rendering passes measured compatibility; then remove it with dependency and asset cleanup.
- [ ] Replace jsPDF and pdf-lib only after writer and editing parity tests pass.

## 4. Rich text and editor foundations

- [ ] Define a framework-independent document tree, marks, blocks, tables, embeds, selection and transaction model.
- [ ] Implement commands, keyboard mapping, history/undo-redo and deterministic serialization.
- [ ] Add collaboration-ready transaction/version contracts without prematurely coupling core to a realtime provider.
- [ ] Keep React/Tiptap UI bindings as replaceable presentation adapters during migration.
- [ ] Add import/export interoperability fixtures for HTML, Markdown and Office document formats.
- [ ] Replace Tiptap extensions incrementally only after accessibility, IME, clipboard, selection and editing parity are verified.

## 5. First-party media and image engines

- [ ] Define a first-party image scene model with transforms, layers, masks, selections and adjustment stacks.
- [ ] Add deterministic image export, colour profiles, alpha preservation and metadata policy.
- [ ] Expand codec adapters only where platform support and licensing are clear; preserve original assets when conversion would be destructive.
- [ ] Build audio processing adapters for decoding, resampling, waveform generation, trim, fades, speed and pitch while preserving channels and sample metadata.
- [ ] Add a render graph and video timeline model with deterministic timebase, tracks, transitions and export contracts.
- [ ] Keep browser APIs and native codecs in platform adapters; do not import browser globals into shared core.
- [ ] Add independent fixtures, performance budgets and cancellation/cleanup tests before removing existing libraries.

## 6. Additional product-quality opportunities

- [ ] Add a first-party document preview hub with searchable file metadata and safe local previews.
- [ ] Add batch file conversion queues with pause/resume, retry, per-file errors and export manifests.
- [ ] Add cross-tool calculation presets and reusable formula snippets with explicit variable schemas.
- [ ] Add user-facing import/export compatibility reports so unsupported features are disclosed before conversion.
- [ ] Add local job history for long-running media/document operations without persisting source file contents by default.
- [ ] Add diagnostics that explain capability fallbacks without exposing sensitive local paths or content.
- [ ] Add performance telemetry only with privacy-respecting aggregation and clear opt-in/retention rules.

## Ownership and licence gates

- [ ] Record exact package versions, direct/transitive imports, worker files, copied assets and resolved licence metadata.
- [ ] Review fonts, codecs, WASM, test fixtures and sample documents separately from package licences.
- [ ] Write replacement implementations independently against public specifications and self-created/appropriately licensed fixtures.
- [ ] Preserve attribution and notices required by dependencies that remain in use.
- [ ] Do not claim ownership of third-party standards, file formats, trademarks, codecs or upstream implementation code.
- [ ] Remove each dependency only after parity, security, accessibility, performance, cross-platform tests and fallback review pass.
