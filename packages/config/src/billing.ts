import billingConfig from "../data/billing.json";

/** Canonical tiers, pricing, limits and flexible feature entitlements. */
export const BILLING = billingConfig;
export type BillingConfig = typeof BILLING;
export type PremiumTier = "free" | "flexible" | "standard" | "pro";
export type FlexibleToolId = "composer" | "quiz" | "pdf" | "anonlink" | "text-editor" | "images";
