import billingConfig from "../data/billing.json" with { type: "json" };

/** Canonical tiers, pricing, limits and flexible feature entitlements. */
export const BILLING = billingConfig;
export type BillingConfig = typeof BILLING;
export type PremiumTier = keyof typeof BILLING.tiers;
export type FlexibleToolId = "composer" | "quiz" | "pdf" | "anonlink" | "text-editor" | "images";
