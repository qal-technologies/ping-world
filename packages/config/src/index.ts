import productConfig from "../data/product.json";
import identityConfig from "../data/identity.json";
import billingConfig from "../data/billing.json";
import appearanceConfig from "../data/appearance.json";

/** Canonical product metadata shared by web, desktop and mobile. */
export const PRODUCT = productConfig;

/** Stable app identifiers and local namespaces; independent of any parent company. */
export const PLATFORM_IDENTITY = identityConfig;

/** Shared subscription tiers, pricing, limits and flexible entitlements. */
export const BILLING = billingConfig;

/** Pro-only visual styles, navigation arrangements and effects. */
export const PRO_APPEARANCE = appearanceConfig;

export type ProductConfig = typeof PRODUCT;
export type PlatformIdentity = typeof PLATFORM_IDENTITY;
export type BillingConfig = typeof BILLING;
export type ProAppearanceConfig = typeof PRO_APPEARANCE;

/** Supported Pro appearance identifiers shared across platforms. */
export type ProInterfaceStyle = "classic" | "violet" | "cyan" | "amber" | "compact";

/** Canonical subscription tier identifiers shared across platforms. */
export type PremiumTier = "free" | "flexible" | "standard" | "pro";

/** Canonical individually purchasable tool entitlements. */
export type FlexibleToolId = "composer" | "quiz" | "pdf" | "anonlink" | "text-editor" | "images";

/** Supported Pro navigation arrangements shared by all clients. */
export type ProNavigationStyle = "standard" | "pill" | "bottom" | "sidebar";

/** Supported Pro visual effects shared by all clients. */
export type ProEffectStyle = "none" | "shadow" | "glow" | "glitter";
