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
export type ProInterfaceStyle = (typeof PRO_APPEARANCE.styles)[number]["id"];

/** Canonical subscription tier identifiers shared across platforms. */
export type PremiumTier = (typeof BILLING.tierOrder)[number];

/** Canonical individually purchasable tool entitlements. */
export type FlexibleToolId = (typeof BILLING.flexibleFeatures)[number]["id"];

/** Supported Pro navigation arrangements shared by all clients. */
export type ProNavigationStyle = (typeof PRO_APPEARANCE.navigationStyles)[number]["id"];

/** Supported Pro visual effects shared by all clients. */
export type ProEffectStyle = (typeof PRO_APPEARANCE.effectStyles)[number]["id"];
