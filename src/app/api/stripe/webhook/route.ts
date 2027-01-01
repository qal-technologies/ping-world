import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { readTextWithinLimit } from '@/lib/api-auth';
import { sendThemedEmail } from '@/lib/email/resend';
import { FLEXIBLE_FEATURES, readFlexibleTools } from '@/lib/config/premium';
import { clearExpiredPremiumQuizData } from '@/lib/quiz/clear-expired-premium-data';
import { syncFlexibleSubscription } from '@/lib/billing/flexible-subscriptions';

export const runtime = 'nodejs';

function validStripeSignature(
  rawBody: string,
  signature: string,
  secret: string,
) {
  const fields = signature.split(',').map((part) => part.split('=', 2));
  const timestamp = fields.find(([key]) => key === 't')?.[1];
  const signatures = fields
    .filter(([key]) => key === 'v1')
    .map(([, value]) => value)
    .filter(Boolean);
  if (
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
    signatures.length === 0
  )
    return false;
  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest();
  return signatures.some((value) => {
    if (!/^[a-f0-9]{64}$/i.test(value)) return false;
    const candidate = Buffer.from(value, 'hex');
    return (
      candidate.length === expected.length &&
      timingSafeEqual(candidate, expected)
    );
  });
}

export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get('stripe-signature') || '';
  if (!secret)
    return NextResponse.json(
      { error: 'Webhook not configured.' },
      { status: 503 },
    );
  let rawBody: string;
  try {
    rawBody = await readTextWithinLimit(request, 1_000_000);
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') {
      return NextResponse.json({ error: 'Webhook payload is too large.' }, { status: 413 });
    }
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 });
  }
  if (!validStripeSignature(rawBody, signature, secret)) {
    return NextResponse.json(
      { error: 'Invalid webhook signature.' },
      { status: 400 },
    );
  }

  try {
    const event = JSON.parse(rawBody) as {
      type?: string;
      data?: { object?: Record<string, any> };
    };
    const admin = getSupabaseAdmin();
    const webhookStripeKey = process.env.STRIPE_SECRET_KEY;
    if (event.type === 'invoice.paid') {
      const invoice = event.data?.object;
      const rawSubscriptionId =
        invoice?.subscription ||
        invoice?.parent?.subscription_details?.subscription ||
        '';
      const subscriptionId =
        typeof rawSubscriptionId === 'object' ?
          String(rawSubscriptionId.id || '')
        : String(rawSubscriptionId);
      const stripeKey = process.env.STRIPE_SECRET_KEY;
      if (!subscriptionId || !stripeKey)
        return NextResponse.json({ received: true });
      const response = await fetch(
        `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
        {
          headers: { Authorization: `Bearer ${stripeKey}` },
          signal: AbortSignal.timeout(8_000),
          cache: 'no-store',
        },
      );
      const subscription = await response.json().catch(() => null);
      if (!response.ok || !subscription)
        return NextResponse.json(
          { error: 'Could not verify renewed subscription.' },
          { status: 503 },
        );
      if (
        !['active', 'trialing'].includes(String(subscription.status)) ||
        !Number.isFinite(Number(subscription.current_period_end))
      )
        return NextResponse.json({ received: true });
      const userId = String(subscription.metadata?.user_id || '');
      if (!/^[0-9a-f-]{36}$/i.test(userId))
        return NextResponse.json({ received: true });
      if (String(subscription.metadata?.tier) === 'flexible') {
        await syncFlexibleSubscription(userId, subscription, 'upsert');
        return NextResponse.json({ received: true, renewed: true });
      }
      const tier =
        (
          ['flexible', 'standard', 'pro'].includes(
            String(subscription.metadata?.tier),
          )
        ) ?
          String(subscription.metadata.tier)
        : 'free';
      const tools =
        tier === 'flexible' ?
          readFlexibleTools(subscription.metadata)
        : tier === 'free' ? []
        : [];
      if (tier === 'flexible' && tools.length === 0)
        return NextResponse.json(
          { error: 'Renewed flexible plan has no valid tool.' },
          { status: 400 },
        );
      const { data: account, error: accountError } =
        await admin.auth.admin.getUserById(userId);
      if (accountError || !account.user)
        return NextResponse.json(
          { error: 'Subscription account is unavailable.' },
          { status: 503 },
        );
      const expiresAt = new Date(
        Number(subscription.current_period_end) * 1000,
      ).toISOString();
      const { error: updateError } = await admin.auth.admin.updateUserById(
        userId,
        {
          app_metadata: {
            ...account.user.app_metadata,
            tier,
            tier_expires_at: expiresAt,
            tier_expired_at: null,
            purchased_tools: tools,
            stripe_subscription_id: subscriptionId,
            stripe_customer_id: String(subscription.customer || ''),
            auto_renew: !subscription.cancel_at_period_end,
            billing_cycle: subscription.items?.data?.[0]?.price?.recurring?.interval === 'year' ? 'yearly' : 'monthly',
          },
        },
      );
      if (updateError)
        return NextResponse.json(
          { error: 'Could not apply renewed subscription.' },
          { status: 503 },
        );
      const { error: profileError } = await admin
        .from('profiles')
        .upsert({ id: userId, tier, updated_at: new Date().toISOString() });
      if (profileError)
        return NextResponse.json(
          { error: 'Could not update renewed subscription profile.' },
          { status: 503 },
        );
      return NextResponse.json({ received: true, renewed: true });
    }
    if (
      event.type === 'customer.subscription.deleted' ||
      event.type === 'customer.subscription.updated'
    ) {
      const eventSubscription = event.data?.object;
      if (!eventSubscription)
        return NextResponse.json(
          { error: 'Subscription event is incomplete.' },
          { status: 400 },
        );
      let subscription: Record<string, any> = eventSubscription;
      if (event.type === 'customer.subscription.updated') {
        if (!webhookStripeKey)
          return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 });
        const latestResponse = await fetch(
          `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(String(subscription.id || ''))}`,
          { headers: { Authorization: `Bearer ${webhookStripeKey}` }, cache: 'no-store', signal: AbortSignal.timeout(8_000) },
        );
        const latestSubscription = await latestResponse.json().catch(() => null);
        if (!latestResponse.ok || !latestSubscription)
          return NextResponse.json({ error: 'Could not verify the latest subscription update.' }, { status: 503 });
        subscription = latestSubscription as Record<string, any>;
      }
      const userId = String(subscription?.metadata?.user_id || '');
      if (!/^[0-9a-f-]{36}$/i.test(userId))
        return NextResponse.json({ received: true });
      if (String(subscription?.metadata?.tier) === 'flexible') {
        await syncFlexibleSubscription(
          userId,
          subscription,
          event.type === 'customer.subscription.deleted' ? 'delete' : 'upsert',
        );
        return NextResponse.json({ received: true });
      }
      const subscriptionActive =
        event.type === 'customer.subscription.updated' &&
        ['active', 'trialing'].includes(String(subscription?.status)) &&
        Number.isFinite(Number(subscription?.current_period_end));
      const tier =
        (
          subscriptionActive &&
          ['flexible', 'standard', 'pro'].includes(
            String(subscription?.metadata?.tier),
          )
        ) ?
          String(subscription.metadata.tier)
        : 'free';
      const expiresAt =
        subscriptionActive ?
          new Date(Number(subscription.current_period_end) * 1000).toISOString()
        : new Date().toISOString();
      const tools =
        tier === 'free' ? []
        : tier === 'flexible' ?
          readFlexibleTools(subscription?.metadata)
        : [];
      const { data: account, error: accountError } =
        await admin.auth.admin.getUserById(userId);
      if (accountError || !account.user)
        return NextResponse.json(
          { error: 'Subscription account is unavailable.' },
          { status: 503 },
        );
      const { error } = await admin.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...account.user.app_metadata,
          tier,
          tier_expires_at: expiresAt,
          tier_expired_at: tier === 'free' ? expiresAt : null,
          purchased_tools: tools,
          stripe_subscription_id: subscription.id,
          stripe_customer_id: String(subscription.customer || ''),
          auto_renew: !subscription.cancel_at_period_end,
          billing_cycle: subscription.items?.data?.[0]?.price?.recurring?.interval === 'year' ? 'yearly' : 'monthly',
        },
      });
      if (error)
        return NextResponse.json(
          { error: 'Could not update subscription status.' },
          { status: 503 },
        );
      const { error: profileError } = await admin
        .from('profiles')
        .upsert({ id: userId, tier, updated_at: new Date().toISOString() });
      if (profileError)
        return NextResponse.json(
          { error: 'Could not update subscription profile.' },
          { status: 503 },
        );
      if (tier === 'free') {
        try {
          await clearExpiredPremiumQuizData(admin, userId);
        } catch (cleanupError) {
          console.error(
            '[stripe/webhook] Premium quiz cleanup failed:',
            cleanupError instanceof Error ? cleanupError.message : 'unknown',
          );
          return NextResponse.json(
            { error: 'Plan changed, but premium quiz cleanup will retry.' },
            { status: 503 },
          );
        }
      } else if (
        event.type === 'customer.subscription.updated' &&
        (() => {
          const previous = account.user.app_metadata || {};
          const previousTier = String(previous.tier || 'free');
          const rank: Record<string, number> = {
            free: 0,
            flexible: 1,
            standard: 2,
            pro: 3,
          };
          const previousTools =
            Array.isArray(previous.purchased_tools) ?
              previous.purchased_tools.map(String)
            : [];
          const hadQuiz =
            previousTier === 'pro' ||
            previousTier === 'standard' ||
            (previousTier === 'flexible' &&
              previousTools.some((tool) =>
                ['quiz'].includes(
                  tool.toLowerCase(),
                ),
              ));
          const hasQuiz =
            tier === 'pro' ||
            tier === 'standard' ||
            (tier === 'flexible' &&
              tools.some((tool) =>
                ['quiz'].includes(
                  tool.toLowerCase(),
                ),
              ));
          return (
            (rank[tier] ?? 0) < (rank[previousTier] ?? 0) ||
            (hadQuiz && !hasQuiz)
          );
        })()
      ) {
        try {
          await clearExpiredPremiumQuizData(admin, userId, tier, tools);
        } catch (cleanupError) {
          console.error(
            '[stripe/webhook] Tier-change quiz cleanup failed:',
            cleanupError instanceof Error ? cleanupError.message : 'unknown',
          );
          return NextResponse.json(
            {
              error: 'Plan changed, but assessment feature cleanup will retry.',
            },
            { status: 503 },
          );
        }
      }
      return NextResponse.json({ received: true });
    }
    if (event.type !== 'checkout.session.completed')
      return NextResponse.json({ received: true });
    const session = event.data?.object;
    if (
      !session ||
      session.mode !== 'subscription' ||
      !['paid', 'no_payment_required'].includes(session.payment_status)
    ) {
      return NextResponse.json({ received: true });
    }
    const userId = String(
      session.metadata?.user_id || session.client_reference_id || '',
    );
    const tier = String(session.metadata?.tier || '');
    const selectedTool = String(session.metadata?.selectedFlexibleToolId || '');
    if (
      !/^[0-9a-f-]{36}$/i.test(userId) ||
      !['flexible', 'standard', 'pro'].includes(tier) ||
      typeof session.subscription !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Invalid checkout metadata.' },
        { status: 400 },
      );
    }
    if (
      tier === 'flexible' &&
      !FLEXIBLE_FEATURES.some((feature) => feature.id === selectedTool)
    ) {
      return NextResponse.json(
        { error: 'Invalid flexible plan feature.' },
        { status: 400 },
      );
    }
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey)
      return NextResponse.json(
        { error: 'Billing is not configured.' },
        { status: 503 },
      );
    const subscriptionResponse = await fetch(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(session.subscription)}`,
      {
        headers: { Authorization: `Bearer ${stripeKey}` },
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!subscriptionResponse.ok)
      return NextResponse.json(
        { error: 'Could not verify subscription status.' },
        { status: 503 },
      );
    const subscription = await subscriptionResponse.json();
    if (
      !['active', 'trialing'].includes(subscription.status) ||
      !Number.isFinite(subscription.current_period_end)
    ) {
      return NextResponse.json({ received: true });
    }

    const { data: account, error: userError } =
      await admin.auth.admin.getUserById(userId);
    if (userError || !account.user?.email || !account.user.email_confirmed_at)
      return NextResponse.json(
        { error: 'Subscription account is unavailable.' },
        { status: 503 },
      );
    const expiresAt = new Date(
      subscription.current_period_end * 1000,
    ).toISOString();
    if (
      String(session.metadata?.autoRenew || session.metadata?.auto_renew) === 'false' &&
      !subscription.cancel_at_period_end
    ) {
      const cancelResponse = await fetch(
        `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(session.subscription)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            cancel_at_period_end: 'true',
          }).toString(),
          signal: AbortSignal.timeout(8_000),
        },
      );
      const cancelUpdate = await cancelResponse.json().catch(() => null);
      if (!cancelResponse.ok || !cancelUpdate)
        return NextResponse.json(
          { error: 'Could not apply the selected non-renewing plan.' },
          { status: 503 },
        );
      Object.assign(subscription, cancelUpdate);
    }
    const actualInterval = String(
      subscription.items?.data?.[0]?.price?.recurring?.interval || '',
    );
    const requestedCycle = String(session.metadata?.billingCycle || '');
    if (
      (requestedCycle === 'monthly' && actualInterval !== 'month') ||
      (requestedCycle === 'yearly' && actualInterval !== 'year')
    ) {
      return NextResponse.json(
        {
          error:
            'The purchased billing interval did not match the selected plan.',
        },
        { status: 400 },
      );
    }
    let updateError: unknown = null;
    if (tier === 'flexible') {
      try { await syncFlexibleSubscription(userId, subscription, 'upsert'); }
      catch (error) { updateError = error; }
    } else {
      const result = await admin.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...account.user.app_metadata,
          tier,
          tier_expires_at: expiresAt,
          tier_expired_at: null,
          purchased_tools: [],
          stripe_customer_id: String(session.customer || ''),
          stripe_subscription_id: session.subscription,
          auto_renew: !subscription.cancel_at_period_end,
          billing_cycle: requestedCycle,
        },
      });
      updateError = result.error;
    }
    if (updateError)
      return NextResponse.json(
        { error: 'Could not apply subscription.' },
        { status: 503 },
      );

    const emailKey = `subscription:${session.id}`;
    const { error: claimError } = await admin
      .from('transactional_email_events')
      .insert({
        owner_id: userId,
        event_key: emailKey,
        email_type: 'subscription_confirmed',
        status: 'pending',
      });
    if (!claimError) {
      try {
        await sendThemedEmail(
          account.user.email,
          'Your Ping World subscription is active',
          'Subscription confirmed',
          `Your ${tier} subscription is active through ${new Date(expiresAt).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}. Your plan features are now available in Ping World.`,
          emailKey,
        );
        await admin
          .from('transactional_email_events')
          .update({ status: 'sent', sent_at: new Date().toISOString() })
          .eq('event_key', emailKey);
      } catch {
        await admin
          .from('transactional_email_events')
          .delete()
          .eq('event_key', emailKey)
          .eq('status', 'pending');
        return NextResponse.json(
          { error: 'Subscription applied, email delivery will retry.' },
          { status: 503 },
        );
      }
    } else if (claimError.code !== '23505') {
      return NextResponse.json(
        { error: 'Subscription applied, email could not be queued.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json(
      { error: 'Webhook processing failed.' },
      { status: 503 },
    );
  }
}
