import sharedConfig from "../product.json";

/** Canonical product metadata shared by web, desktop and mobile. Keep secrets and runtime APIs out. */
export const PRODUCT = sharedConfig.product;

/** Stable app identifiers and local namespaces; independent of any parent/holding company. */
export const PLATFORM_IDENTITY = sharedConfig.platformIdentity;

export type ProductConfig = typeof PRODUCT;
export type PlatformIdentity = typeof PLATFORM_IDENTITY;

/** Shared pricing, entitlement limits and Pro appearance options. */
export const BILLING = sharedConfig.billing;
export type BillingConfig = typeof BILLING;

/** Supported Pro appearance identifiers shared by web, desktop and mobile. */
export type ProInterfaceStyle = "classic" | "violet" | "cyan" | "amber" | "compact";

/** Canonical subscription tier identifiers shared across platforms. */
export type PremiumTier = "free" | "flexible" | "standard" | "pro";

/** Canonical individually purchasable tool entitlements. */
export type FlexibleToolId = "composer" | "quiz" | "pdf" | "anonlink" | "text-editor" | "images";

/** Supported Pro navigation arrangements shared by all clients. */
export type ProNavigationStyle = "standard" | "pill" | "bottom" | "sidebar";

/** Supported Pro visual effects shared by all clients. */
export type ProEffectStyle = "none" | "shadow" | "glow" | "glitter";
