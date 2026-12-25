import { BILLING } from '@ping-world/config';

/**
 * Premium tier definitions for PingWorld.
 * All tier checks, limits, and feature gates should reference this file.
 */

export interface FlexibleIds {
  id: 'composer' | 'quiz' | 'pdf' | 'anonlink' | 'text-editor' | 'images';
}
export type FlexibleToolId = FlexibleIds['id'];

// Keep old stored subscriptions usable after the routes and tool keys became
// generic. Every new entitlement is written with the canonical key below.
const LEGACY_FLEXIBLE_TOOL_IDS: Record<string, FlexibleToolId> = {
  quizzable: 'quiz',
  'quiz-builder': 'quiz',
  'pdf-studio': 'pdf',
  editor: 'text-editor',
  image: 'images',
};

export function normalizeFlexibleToolId(value: unknown): FlexibleToolId | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  const canonical = LEGACY_FLEXIBLE_TOOL_IDS[normalized] || normalized;
  return FLEXIBLE_FEATURES.some((feature) => feature.id === canonical)
    ? canonical as FlexibleToolId
    : null;
}
// Define flexible plan features & pricing configuration
export interface FlexibleFeature {
  id: FlexibleIds['id'];
  label: string;
  monthly: number;
  yearly: number;
}

export interface FlexibleToolEntitlement {
  toolId: string;
  subscriptionId: string | null;
  startsAt: string;
  expiresAt: string;
  billingCycle: 'monthly' | 'yearly';
  autoRenew: boolean;
}


// Modular and easily tweakable individual pricing rules for the flexible plan
export const FLEXIBLE_FEATURES: FlexibleFeature[] =
  BILLING.flexibleFeatures.map((feature) => ({ ...feature })) as FlexibleFeature[];

/** Read only explicitly purchased flexible tools from trusted account metadata. */
export function readFlexibleTools(metadata: Record<string, any> | null | undefined): string[] {
  if (!metadata) return [];
  const raw: unknown = metadata.flexibleTools ?? metadata.purchased_tools;
  let values: unknown[];
  if (Array.isArray(raw)) {
    values = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      values = Array.isArray(parsed) ? parsed : [];
    } catch {
      values = raw.split(',').map((value) => value.trim()).filter(Boolean);
    }
  } else {
    values = metadata.selectedFlexibleToolId ? [metadata.selectedFlexibleToolId] : [];
  }
  return Array.from(new Set(values
    .map(normalizeFlexibleToolId)
    .filter((value): value is FlexibleToolId => value !== null)));
}

/** Per-tool paid periods. Legacy flexible accounts are mapped to their existing
 * shared period until each tool is next renewed or separately purchased. */
export function readFlexibleEntitlements(
  metadata: Record<string, any> | null | undefined,
): FlexibleToolEntitlement[] {
  if (!metadata) return [];
  let raw: unknown = metadata.flexible_entitlements;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = []; }
  }
  if (Array.isArray(raw)) {
    const seen = new Set<string>();
    return raw.flatMap((entry): FlexibleToolEntitlement[] => {
      if (!entry || typeof entry !== 'object') return [];
      const item = entry as Record<string, unknown>;
      const toolId = normalizeFlexibleToolId(item.toolId);
      const startsAt = typeof item.startsAt === 'string' ? item.startsAt : '';
      const expiresAt = typeof item.expiresAt === 'string' ? item.expiresAt : '';
      const billingCycle = item.billingCycle === 'yearly' ? 'yearly' : 'monthly';
      if (!toolId ||
        !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(expiresAt)) || seen.has(toolId)) return [];
      seen.add(toolId);
      return [{
        toolId,
        subscriptionId: typeof item.subscriptionId === 'string' ? item.subscriptionId : null,
        startsAt,
        expiresAt,
        billingCycle,
        autoRenew: item.autoRenew === true,
      }];
    });
  }
  const expiresAt = typeof metadata.tier_expires_at === 'string' ? metadata.tier_expires_at : '';
  if (!Number.isFinite(Date.parse(expiresAt))) return [];
  const startsAt = typeof metadata.tier_started_at === 'string' && Number.isFinite(Date.parse(metadata.tier_started_at))
    ? metadata.tier_started_at
    : new Date(0).toISOString();
  const billingCycle = metadata.billing_cycle === 'yearly' ? 'yearly' : 'monthly';
  return readFlexibleTools(metadata).map((toolId) => ({
    toolId,
    subscriptionId: typeof metadata.stripe_subscription_id === 'string' ? metadata.stripe_subscription_id : null,
    startsAt,
    expiresAt,
    billingCycle,
    autoRenew: metadata.auto_renew === true,
  }));
}

export function activeFlexibleEntitlements(
  metadata: Record<string, any> | null | undefined,
  now = Date.now(),
): FlexibleToolEntitlement[] {
  return readFlexibleEntitlements(metadata).filter((entry) => Date.parse(entry.expiresAt) > now);
}

export function flexibleEntitlementSummary(entries: FlexibleToolEntitlement[], now = Date.now()) {
  const active = entries.filter((entry) => Date.parse(entry.expiresAt) > now);
  return {
    active,
    tools: Array.from(new Set(active.map((entry) => entry.toolId))),
    expiresAt: active.reduce<string | null>((latest, entry) =>
      !latest || Date.parse(entry.expiresAt) > Date.parse(latest) ? entry.expiresAt : latest, null),
    autoRenew: active.some((entry) => entry.autoRenew),
    subscriptionId: active.find((entry) => entry.subscriptionId)?.subscriptionId || null,
  };
}

export type PremiumTier = 'free' | 'flexible' | 'standard' | 'pro';

export interface TierConfig {
  label: string;
  badge: string;
  color: string;
  maxExpiryDays: number;
  minExpiryDays: number;
  aiRequestsPerMinute: number;
  maxQuizzes: number;
  maxMessages: number;
  publicInbox: boolean;
  proTools: boolean;
  prioritySupport: boolean;
  description: string;
  price: {
    monthly: number | null;
    yearly: number | null;
  };
}

type SharedTierConfig = Omit<TierConfig, "maxQuizzes" | "maxMessages"> & {
  maxQuizzes: number | null;
  maxMessages: number | null;
};

const sharedTierConfig = BILLING.tiers as Record<PremiumTier, SharedTierConfig>;

/** Runtime entitlements are derived from the cross-platform billing source. */
export const PREMIUM_TIERS: Record<PremiumTier, TierConfig> = Object.fromEntries(
  (Object.keys(sharedTierConfig) as PremiumTier[]).map((tier) => {
    const config = sharedTierConfig[tier];
    return [tier, {
      ...config,
      maxQuizzes: config.maxQuizzes ?? Infinity,
      maxMessages: config.maxMessages ?? Infinity,
    }];
  }),
) as Record<PremiumTier, TierConfig>;

/**
 * Compute expiry date based on user tier and requested days.
 * Enforces tier caps silently - clamps to min/max.
 */
export function computeExpiry (tier: PremiumTier, requestedDays: number, isTemplate?: boolean): Date {
  if(isTemplate) return new Date();
  const config = PREMIUM_TIERS[tier];
  // A tier's minimum is the shortest *extended* lifespan it unlocks, not a
  // lower bound for the free choices (1–2 days). Preserve every valid user
  // selection and only cap it at the active tier's maximum.
  const clamped = Math.max(1, Math.min(requestedDays, config.maxExpiryDays));
  const date = new Date();
  date.setDate(date.getDate() + clamped);
  return date;
}

/**
 * Returns the tier from user metadata string, defaults to 'free'.
 */
export function resolveTier(raw: unknown): PremiumTier {
  if (raw === 'flexible' || raw === 'standard' || raw === 'pro') return raw;
  return 'free';
}

/**
 * Whether the given tier can access a feature gated to target Tier or above.
 */
const TIER_ORDER: PremiumTier[] = ['free', 'flexible', 'standard', 'pro'];
export function tierAtLeast(userTier: PremiumTier, required: PremiumTier): boolean {
  return TIER_ORDER.indexOf(userTier) >= TIER_ORDER.indexOf(required);
}
