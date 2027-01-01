import { NextRequest, NextResponse } from 'next/server';
import { PRODUCT } from '@ping-world/config/product';
import { getRequestUser, readJsonWithinLimit } from '@/lib/api-auth';
import { getClientIp, isRateLimited } from '@/lib/rate-limiter';
import {
  activeFlexibleEntitlements,
  FLEXIBLE_FEATURES,
  normalizeFlexibleToolId,
  PREMIUM_TIERS,
} from '@/lib/config/premium';

interface CheckoutBody {
  tier: string;
  billingCycle: 'monthly' | 'yearly';
  selectedFlexibleToolId?: string;
  autoRenew?: boolean;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (isRateLimited(ip, 'api:checkout', 5, 60_000).limited) {
      return NextResponse.json(
        { success: false, error: 'Too many requests.' },
        { status: 429 },
      );
    }
    const requestUser = await getRequestUser(req);
    if (
      !requestUser ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        requestUser.id,
      )
    ) {
      return NextResponse.json(
        { success: false, error: 'Sign in to start checkout.' },
        { status: 401 },
      );
    }
    if (!requestUser.email_confirmed_at) {
      return NextResponse.json(
        {
          success: false,
          error: 'Verify your email before starting a subscription.',
        },
        { status: 403 },
      );
    }
    if (
      isRateLimited(requestUser.id, 'api:checkout-account', 5, 60_000).limited
    ) {
      return NextResponse.json(
        { success: false, error: 'Checkout request limit reached.' },
        { status: 429 },
      );
    }
    const body = (await readJsonWithinLimit(req, 8 * 1024)) as CheckoutBody;
    const {
      tier,
      billingCycle,
      selectedFlexibleToolId,
      autoRenew = true,
    } = body;
    // Prices are defined in USD on the server. Never let a caller change the
    // Stripe currency without a trusted server-side conversion and rounding rule.
    const currency = 'USD';
    if (
      !['flexible', 'standard', 'pro'].includes(tier) ||
      !['monthly', 'yearly'].includes(billingCycle) ||
      typeof autoRenew !== 'boolean'
    ) {
      return NextResponse.json(
        { success: false, error: 'Invalid plan selection.' },
        { status: 400 },
      );
    }
    const currentMetadata = requestUser.app_metadata || {};
    const currentTier = String(currentMetadata.tier || 'free');
    const currentExpiry = Date.parse(
      String(currentMetadata.tier_expires_at || ''),
    );
    const activeFlexible =
      currentTier === 'flexible' ?
        activeFlexibleEntitlements(currentMetadata)
      : [];
    const currentPlanActive =
      currentTier === 'flexible' ?
        activeFlexible.length > 0
      : ['standard', 'pro'].includes(currentTier) &&
        Number.isFinite(currentExpiry) &&
        currentExpiry > Date.now();
    const addingFlexibleTool =
      currentPlanActive && currentTier === 'flexible' && tier === 'flexible';
    if (currentPlanActive && !addingFlexibleTool)
      return NextResponse.json(
        {
          success: false,
          error: 'Cancel your current plan before selecting another plan.',
        },
        { status: 409 },
      );
    // One canonical ID is carried into payment metadata, even for an older UI
    // tab that still submits a pre-rename tool key.
    const checkoutToolId =
      tier === 'flexible' ? normalizeFlexibleToolId(selectedFlexibleToolId) : null;
    let amount =
      PREMIUM_TIERS[tier as keyof typeof PREMIUM_TIERS].price[billingCycle];
    if (tier === 'flexible') {
      if (!checkoutToolId) {
        return NextResponse.json(
          { success: false, error: 'Choose one tool for the flexible plan.' },
          { status: 400 },
        );
      }
      const feature = FLEXIBLE_FEATURES.find((item) => item.id === checkoutToolId);
      if (!feature)
        return NextResponse.json(
          { success: false, error: 'Choose a valid tool plan.' },
          { status: 400 },
        );
      amount = feature[billingCycle];
      if (
        addingFlexibleTool &&
        activeFlexible.some((entry) => entry.toolId === checkoutToolId)
      )
        return NextResponse.json(
          {
            success: false,
            error: 'This tool is already included in your current plan.',
          },
          { status: 409 },
        );
    }
    if (!amount || !/^[A-Z]{3}$/.test(currency)) {
      return NextResponse.json(
        { success: false, error: 'Invalid checkout currency or plan.' },
        { status: 400 },
      );
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json(
        {
          success: true,
          sandbox: true,
          url: null,
          tier,
          selectedFlexibleToolId: tier === 'flexible' ? checkoutToolId : null,
          autoRenew,
          message: 'Sandbox checkout is enabled for testing.',
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

    if (stripeSecretKey) {
      // Live Stripe Checkout Session Creation via direct HTTP API
      const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL || PRODUCT.urls.web;
      let safeOrigin = new URL(PRODUCT.urls.web).origin;
      try {
        const parsedOrigin = new URL(configuredOrigin);
        if (parsedOrigin.protocol === 'https:' ||
          (process.env.NODE_ENV !== 'production' && parsedOrigin.hostname === 'localhost')) {
          safeOrigin = parsedOrigin.origin;
        }
      } catch {
        // Keep the canonical product origin if deployment configuration is malformed.
      }
      const params = new URLSearchParams();
      params.append('payment_method_types[]', 'card');
      params.append('mode', 'subscription');
      params.append(
        'success_url',
        `${safeOrigin}/pricing?checkout_success=true&tier=${encodeURIComponent(tier)}`,
      );
      params.append(
        'cancel_url',
        `${safeOrigin}/pricing?checkout_canceled=true`,
      );
      params.append('client_reference_id', requestUser.id);
      params.append(
        'line_items[0][price_data][currency]',
        currency.toLowerCase(),
      );
      params.append(
        'line_items[0][price_data][product_data][name]',
        `Ping World ${tier.toUpperCase()} Plan (${tier === 'flexible' ? checkoutToolId : 'All Tools'})`,
      );
      params.append(
        'line_items[0][price_data][product_data][description]',
        `${billingCycle.toUpperCase()} subscription to Ping World tools.`,
      );
      params.append(
        'line_items[0][price_data][unit_amount]',
        String(Math.round(amount * 100)),
      );
      params.append(
        'line_items[0][price_data][recurring][interval]',
        billingCycle === 'yearly' ? 'year' : 'month',
      );
      params.append('line_items[0][quantity]', '1');
      params.append('metadata[tier]', tier);
      params.append('metadata[selectedFlexibleToolId]', checkoutToolId || '');
      params.append('metadata[billingCycle]', billingCycle);
      params.append('metadata[user_id]', requestUser.id);
      params.append('subscription_data[metadata][user_id]', requestUser.id);
      params.append('subscription_data[metadata][tier]', tier);
      params.append(
        'subscription_data[metadata][selectedFlexibleToolId]',
        checkoutToolId || '',
      );
      params.append(
        'subscription_data[metadata][flexibleTools]',
        tier === 'flexible' ? JSON.stringify([checkoutToolId]) : '[]',
      );
      params.append('subscription_data[metadata][billingCycle]', billingCycle);
      params.append('metadata[autoRenew]', String(autoRenew));
      params.append(
        'subscription_data[metadata][autoRenew]',
        String(autoRenew),
      );
      if (!autoRenew)
        params.append('subscription_data[cancel_at_period_end]', 'true');

      const stripeRes = await fetch(
        'https://api.stripe.com/v1/checkout/sessions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        },
      );

      const session = await stripeRes.json().catch(() => null);

      if (!stripeRes.ok) {
        throw new Error(
          session?.error?.message ||
            'Failed to initialize Stripe checkout session.',
        );
      }

      return NextResponse.json({ success: true, url: session.url });
    }

    return NextResponse.json(
      { success: false, error: 'Payment gateway is unavailable.' },
      { status: 503 },
    );
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      return NextResponse.json(
        { success: false, error: 'Request is too large.' },
        { status: 413 },
      );
    }
    console.error('[/api/checkout/session] Request failed:', err);
    const message =
      process.env.NODE_ENV !== 'production' && err instanceof Error ?
        err.message
      : 'Failed to initialize payment gateway.';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
