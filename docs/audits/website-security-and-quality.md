# Ping World Website Security & Quality Audit

**Status:** Active audit. This document records verified findings and prevents unresolved work from being mistaken for production readiness.

## Verified changes in this audit pass

| Area | Finding | Action |
|---|---|---|
| Password generator | The tool used `Math.random()` while describing output as cryptographically secure. | Replaced with Web Crypto random bytes, rejection sampling and a shared password generator that guarantees each selected character class appears. Added shared-core tests. |
| Encryption tool | The page labelled reversible XOR transformations as AES, TripleDES and RC4. It also embedded a weakly obfuscated password in share links. | Replaced with authenticated AES-256-GCM, PBKDF2-HMAC-SHA-256 (600,000 iterations), random 16-byte salt and 12-byte IV. Passwords are never embedded in URLs. Legacy links are not auto-decrypted. |
| Shared encryption engine | The generic engine silently fell back to XOR and a mock HMAC when Web Crypto was unavailable. | Removed insecure fallbacks. Encryption and HMAC now fail closed and use Web Crypto. |
| Secure state engine | The old implementation called XOR-obfuscated in-memory data encrypted state. | Replaced with asynchronous AES-GCM encrypted ephemeral memory state. It is explicitly not persistent storage or hardware-backed secure storage. |
| Session engine | Synchronous token methods used a weak custom hash as a signature fallback. | Removed weak signing fallbacks. Async HS256 uses Web Crypto; synchronous methods fail closed. |
| Password utility engine | Password hashing used a fast DJB2 checksum and accepted plaintext equality; generation used `Math.random()`. | Replaced with versioned PBKDF2-HMAC-SHA-256 hashes and secure random generation. Plaintext/legacy weak hashes are not accepted. |
| Request body parsing | JSON parsing buffered the full request before enforcing a size limit. | Added incremental byte-counted request readers. Stripe webhook raw bodies now use the bounded reader too. |
| Rate limiter | The in-memory map was unbounded and relied on a background cleanup interval; proxy IP extraction used the first forwarded value. | Added bounded storage, opportunistic cleanup, no background interval and validated proxy address extraction. **This remains per-process and is not a distributed production rate limiter.** |
| Checkout | A caller could submit a different Stripe currency, and redirect origin could be derived from the request host. | Currency is server-controlled (USD until a trusted conversion path exists); redirect origin comes from canonical product configuration or a validated deployment origin. |
| Social publishing | All users could trigger posts through application-wide environment tokens; missing credentials returned simulated success. | Publishing now fails closed with an explicit unavailable response until per-user OAuth, scoped token storage, ownership checks and revocation exist. No shared provider tokens are used. |
| AI API | The route placed the Gemini key in the request URL, used an outdated model ID, accepted weakly validated payloads and had no provider timeout. | The key is sent in the documented header; model and limits are centralized; request fields and provider output are validated; request bodies are bounded and provider calls time out. |
| Tool catalogue | Website pages maintained a second list of tool names, routes, categories and icons separate from the shared catalogue. | Website compatibility exports now derive from `packages/catalogue`; related-tool discovery uses the same metadata and supports nested tool routes. |
| Word Counter | Word counting relied on whitespace splitting and a simplistic readability claim. | Added a shared Unicode-aware engine for word and grapheme counts, sentences, paragraphs, reading/speaking estimates, sentence structure and frequent terms. The UI labels complexity as a heuristic and defers analysis to keep typing responsive. |
| Product identity | Website metadata and native app identifiers contained parent-company attribution. | Added canonical `packages/config/product.json`; removed Basic Alley identifiers/attribution from the reviewed pages and native app IDs. Desktop/mobile IDs are checked against the shared config in CI. |
| SEO metadata | Tool pages duplicated metadata and included outdated company claims and inconsistent descriptions. | Added a shared metadata factory backed by the canonical product configuration and migrated the audited public tool routes. |

## Important remaining risks / work

1. **Distributed abuse protection:** replace the per-process limiter with an atomic shared store (for example, a Supabase RPC-backed counter or a dedicated rate-limit service). Per-instance memory limits are only a temporary guard.
2. **Social publishing:** direct publishing is intentionally disabled. Implement per-user OAuth, scopes, token storage, consent, revocation, provider-specific idempotency and ownership checks before enabling it again.
3. **Quiz privacy and integrity:** audit private quiz access, public response endpoints, attempt-token issuance, device keys, answer-key handling, response ownership, rate limits and data retention end-to-end.
4. **Payments:** verify webhook event idempotency, subscription ownership, duplicate delivery handling, customer mapping and cancellation/update races.
5. **URL shortener:** audit redirect validation, custom alias collisions, expiry enforcement, access control, analytics PII and abuse reporting.
6. **File/document tools:** audit parser/library versions, decompression limits, memory bounds, MIME sniffing, export paths, archive traversal and unsafe document content.
7. **HTML and rich content:** audit sanitization and output encoding in the text editor, email builder, chat/post mockups, quiz explanations and public profile/showroom content.
8. **Storage and account sync:** audit localStorage/IndexedDB contents, ownership checks, RLS policies, offline conflict resolution, cache invalidation and logout cleanup.
9. **AI endpoints:** audit request quotas, provider key handling, prompt/data retention, timeout/cancellation, output validation and user-facing disclosure.
12. **All pages and tools:** verify actual functionality, keyboard/touch accessibility, responsive layouts, reduced motion, errors, loading states, performance, discoverability and related-tool recommendations.

## Audit rules

- Do not call a feature production-ready because a UI exists or an API returns success.
- Distinguish local-only, simulated, online-dependent and fully integrated behavior.
- Never store privileged provider keys in web bundles, desktop or mobile clients.
- Do not claim encryption, secure storage, privacy or cryptographic strength unless the implementation and tests support it.
- Record findings with file paths, severity, impact, remediation and validation evidence.
- Fix critical security and data-integrity issues before visual polish or new feature expansion.
- Keep the web app as the source of truth for existing tools while extracting reusable domain logic into `packages/` for desktop and mobile.
