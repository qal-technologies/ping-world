# Shared product configuration

This package is the cross-platform source of truth for product metadata, platform identity, billing and Pro appearance. It contains public configuration only; never put secrets, API keys or user-specific runtime data here.

## Domain data

| File | Owns |
|---|---|
| `data/product.json` | Product name, descriptions, URLs, support, legal and web metadata |
| `data/identity.json` | Desktop/mobile application identifiers, schemes and storage namespaces |
| `data/billing.json` | Currency, tier order, plan prices, limits, flexible entitlements, comparisons and benefit copy |
| `data/appearance.json` | Pro minimum tier, style presets, navigation arrangements and visual effects |

Each domain has a small typed module under `src/`. Keep transformations and validation in TypeScript, not in UI components.

## Importing

Most consumers should use the aggregate entry point:

```ts
import {
  PRODUCT,
  PLATFORM_IDENTITY,
  BILLING,
  PRO_APPEARANCE,
  type PremiumTier,
} from "@ping-world/config";
```

A platform that needs only one domain may use its package subpath:

```ts
import { BILLING } from "@ping-world/config/billing";
import { PRO_APPEARANCE } from "@ping-world/config/appearance";
```

The root, desktop and mobile TypeScript configurations map these subpaths to the same source modules. No platform should maintain a second copy of these values.

## Ownership rules

- Tool titles, short/detailed descriptions, keywords, icons, accents, access requirements and execution metadata belong in `packages/catalogue`.
- Prices, plan limits, entitlements and pricing comparison facts belong here in billing data.
- UI-only icon components and CSS class names remain in each renderer.
- Native application identifiers and local namespaces belong in identity data.
- Appearance entitlements and presets belong in appearance data; user-selected preferences belong in the shared preferences contract/storage.
- Do not duplicate a value when it can be derived safely from its canonical source.

## Validation

Run:

```sh
npm run test:config
```

The root `npm test` command includes this package's configuration tests.
