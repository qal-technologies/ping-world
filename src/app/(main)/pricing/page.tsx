'use client';

import { motion } from 'framer-motion';
import {
  CheckCircle,
  X,
  Sparkles,
  Zap,
  Crown,
  Rocket,
  ArrowRight,
  Brain,
  MessageCircle,
  FileText,
  Type,
  ImageIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  PREMIUM_TIERS,
  type PremiumTier,
  FLEXIBLE_FEATURES,
  activeFlexibleEntitlements,
} from '@/lib/config/premium';
import { useAppContext } from '@/context/AppContext';
import { COMPANY } from '@/lib/config/company';
import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { useAppModal } from '@/components/ui/AppModalProvider';

const TIER_ICONS: Record<PremiumTier, React.ReactNode> = {
  free: <Zap className='h-6 w-6' />,
  flexible: <Sparkles className='h-6 w-6' />,
  standard: <Crown className='h-6 w-6' />,
  pro: <Rocket className='h-6 w-6' />,
};

const FEATURES: {
  label: string;
  tiers: Record<PremiumTier, string | boolean>;
}[] = [
  {
    label: 'Quiz Builder',
    tiers: {
      free: '5 quizzes',
      flexible: '20 quizzes',
      standard: '100 quizzes',
      pro: 'Unlimited',
    },
  },
  {
    label: 'Quiz / Message Expiry',
    tiers: {
      free: '2 days',
      flexible: '3–7 days',
      standard: '7–14 days',
      pro: 'Up to 30 days',
    },
  },
  {
    label: 'Anonymous Messages',
    tiers: {
      free: '20 messages',
      flexible: '100 messages',
      standard: '500 messages',
      pro: 'Unlimited',
    },
  },
  {
    label: 'Public Message Board',
    tiers: { free: false, flexible: true, standard: true, pro: true },
  },
  {
    label: 'AI Requests / day',
    tiers: { free: '5', flexible: '15', standard: '30', pro: '60' },
  },
  {
    label: 'Pro-exclusive Tools',
    tiers: { free: false, flexible: false, standard: false, pro: true },
  },
  {
    label: 'CSV Export',
    tiers: { free: true, flexible: true, standard: true, pro: true },
  },
  {
    label: 'Priority Support',
    tiers: { free: false, flexible: false, standard: true, pro: true },
  },
];

const TIER_ORDER: PremiumTier[] = ['free', 'flexible', 'standard', 'pro'];

export function remainingPlanLabel(
  expiresAt: unknown,
  billingCycle: unknown,
  autoRenew?: boolean,
) {
  const end = typeof expiresAt === 'string' ? new Date(expiresAt) : null;
  if (!end || !Number.isFinite(end.getTime())) return '';
  const now = new Date();
  if (end <= now) return 'Plan expired';
  if (billingCycle !== 'yearly') {
    const days = Math.max(
      1,
      Math.ceil((end.getTime() - now.getTime()) / 86_400_000),
    );
    return `${days} ${days === 1 ? 'day' : 'days'} remaining till ${autoRenew ? 'renewal' : 'expiry'}.`;
  }
  let months = Math.max(
    0,
    (end.getFullYear() - now.getFullYear()) * 12 +
      end.getMonth() -
      now.getMonth(),
  );
  const monthAnchor = new Date(now);
  monthAnchor.setMonth(monthAnchor.getMonth() + months);
  if (monthAnchor > end) months -= 1;
  const remainderAnchor = new Date(now);
  remainderAnchor.setMonth(remainderAnchor.getMonth() + months);
  const days = Math.max(
    0,
    Math.ceil((end.getTime() - remainderAnchor.getTime()) / 86_400_000),
  );
  const parts = [
    months > 0 ? `${months} ${months === 1 ? 'month' : 'months'}` : '',
    days > 0 ? `${days} ${days === 1 ? 'day' : 'days'}` : '',
  ].filter(Boolean);
  return `${parts.join(', ') || 'Less than a day'} remaining till ${autoRenew ? 'renewal' : 'expiry'}.`;
}

const TOOL_BENEFITS = [
  {
    id: 'quiz',
    title: 'Quizzable Pro',
    icon: Brain,
    textColor: 'text-pw-primary',
    free: 'Create 5 quizzes with up to 4 options/question.',
    premium:
      'Unlock unlimited questions, more than 4 options, full responsive background images, local logo uploads, and 30-day lifespans.',
  },
  {
    id: 'composer',
    title: 'Creator Hub (Post Composer)',
    icon: Sparkles,
    textColor: 'text-pw-secondary',
    free: 'Basic writing with platform previews.',
    premium:
      'Unlock AI suggestions, translation, branding overlays, draggable logos, and unlimited post draft history syncing.',
  },
  {
    id: 'anonlink',
    title: 'Anonymous Feedback Link',
    icon: MessageCircle,
    textColor: 'text-pw-success',
    free: 'Standard inbox, 2-day lifespan limit.',
    premium:
      'Custom link-id alias, personalized questions, 30-day lifespan, and guest-read Public Message Boards.',
  },
  {
    id: 'pdf',
    title: 'PDF Tool Studio',
    icon: FileText,
    textColor: 'text-pw-warning',
    free: 'Basic document compilation.',
    premium:
      'Chapter-to-page book flow, automatic metrics, title & footer editing, and true textual stream extraction converters.',
  },
  {
    id: 'text-editor',
    title: 'Rich Notes & Editor Pro',
    icon: Type,
    textColor: 'text-pw-cyan',
    free: 'Local markdown & rich document creation with basic exports.',
    premium:
      'Cloud synchronization & backup across devices, unlimited categorized notes, postcard creation, and custom filename exports.',
  },
  {
    id: 'images',
    title: 'Media Editor & Bizzcard Pro',
    icon: ImageIcon,
    textColor: 'text-pw-primary',
    free: 'Standard media manipulation with watermark.',
    premium:
      'Unlocks all luxury business card architectures, watermark removal, custom object vector overlays, and 300 DPI ultra-high-res exports.',
  },
];

export default function PricingPage() {
  const { premiumTier, refresh, user, isLoggedIn } = useAppContext();
  const { showConfirm } = useAppModal();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTierId, setSelectedTierId] = useState<PremiumTier | null>(
    null,
  );
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>(
    'monthly',
  );
  const [isSimulating, setIsSimulating] = useState(false);
  const [autoRenew, setAutoRenew] = useState(true);

  const [selectedFlexibleToolId, setSelectedFlexibleToolId] =
    useState<string>('');

  const [currency, setCurrency] = useState('USD');
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const tierExpiresAt = user?.app_metadata?.tier_expires_at;
  const currentPlanExpiry =
    typeof tierExpiresAt === 'string' ? Date.parse(tierExpiresAt) : Number.NaN;
  const activeFlexible = activeFlexibleEntitlements(user?.app_metadata);
  const activeFlexibleIds = activeFlexible.map((entry) => entry.toolId);
  const currentPlanActive =
    premiumTier === 'flexible' ?
      activeFlexible.length > 0
    : premiumTier !== 'free' &&
      Number.isFinite(currentPlanExpiry) &&
      currentPlanExpiry > Date.now();
  const currentPlanRemaining = remainingPlanLabel(
    tierExpiresAt,
    user?.app_metadata?.billing_cycle,
    user?.app_metadata?.auto_renew,
  );
  const isBlockedByActivePlan = (currentPlan: PremiumTier) => {
    const current = premiumTier === currentPlan;
    return currentPlanActive && !current && currentPlan !== 'free';
  };

  useEffect(() => {
    setIsOnline(navigator.onLine);
    if (!navigator.onLine) return;

    const detectCurrency = async () => {
      try {
        // 1. IP Lookup detection (reliable fallback-free)
        let ipCurrency = '';
        try {
          const res = await fetch('https://ipapi.co/json/');
          const data = await res.json();
          if (data && data.currency) {
            ipCurrency = data.currency;
          }
        } catch (e) {
          console.warn('IP lookup for currency failed:', e);
        }

        // 2. Browser Locale-based detection
        let localeCurrency = 'USD';
        try {
          const locale = navigator.language || 'en-US';
          const localeMap: Record<string, string> = {
            GB: 'GBP',
            DE: 'EUR',
            FR: 'EUR',
            IT: 'EUR',
            ES: 'EUR',
            NL: 'EUR',
            JP: 'JPY',
            CA: 'CAD',
            AU: 'AUD',
            CH: 'CHF',
            CN: 'CNY',
            IN: 'INR',
            KR: 'KRW',
            NZ: 'NZD',
            BR: 'BRL',
            MX: 'MXN',
            ZA: 'ZAR',
            NG: 'NGN',
            FI: 'EUR',
            PL: 'PLN',
            IE: 'EUR',
            PT: 'EUR',
            NO: 'NOK',
            DK: 'DKK',
            SE: 'SEK',
            BE: 'EUR',
            AT: 'EUR',
            BG: 'BGN',
            CZ: 'CZK',
            EE: 'EUR',
            GR: 'EUR',
            HU: 'HUF',
            LT: 'EUR',
            LU: 'EUR',
            LV: 'EUR',
            MT: 'EUR',
            RO: 'RON',
            SK: 'EUR',
          };
          const countryCode = locale.split('-')[1]?.toUpperCase();
          if (countryCode && localeMap[countryCode]) {
            localeCurrency = localeMap[countryCode];
          }
        } catch (e) {
          console.warn('Locale-based currency detection failed:', e);
        }

        // Compare and resolve currency code
        const resolvedCurrency =
          ipCurrency && ipCurrency !== 'USD' ? ipCurrency
          : localeCurrency !== 'USD' ? localeCurrency
          : 'USD';
        setCurrency(resolvedCurrency);

        if (resolvedCurrency && resolvedCurrency !== 'USD') {
          // Fetch live conversion rates from free open.er-api.com
          const rateRes = await fetch('https://open.er-api.com/v6/latest/USD');
          const rateData = await rateRes.json();
          if (rateData && rateData.rates && rateData.rates[resolvedCurrency]) {
            setExchangeRate(rateData.rates[resolvedCurrency]);
          }
        }
      } catch (err) {
        console.warn('Currency conversion setup failed:', err);
      }
    };

    detectCurrency();
  }, []);

  const selectedTier = selectedTierId ? PREMIUM_TIERS[selectedTierId] : null;

  const availableFlexibleTools = FLEXIBLE_FEATURES.filter(
    (feat: any) => !activeFlexibleIds.includes(feat.id),
  );
  const activeFlexFeature =
    FLEXIBLE_FEATURES.find((f: any) => f.id === selectedFlexibleToolId) ||
    availableFlexibleTools[0] ||
    FLEXIBLE_FEATURES[0];
  const displayMonthlyPrice =
    selectedTierId === 'flexible' ?
      activeFlexFeature.monthly
    : selectedTier?.price.monthly || 0;
  const displayYearlyPrice =
    selectedTierId === 'flexible' ?
      activeFlexFeature.yearly
    : selectedTier?.price.yearly || 0;
  const savings = Math.round(displayMonthlyPrice * 12 - displayYearlyPrice);

  const handleCheckout = async () => {
    if (!selectedTierId || !selectedTier) return;

    if (!user) {
      toast.error(
        'Authentication Required: Please register or log in first to purchase a premium plan!',
      );
      return;
    }

    setIsSimulating(true);
    toast.loading(`Connecting...`);

    try {
      const targetPrice =
        billingCycle === 'monthly' ? displayMonthlyPrice : displayYearlyPrice;

      // Invoke server-side checkout session creation
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const res = await fetch('/api/checkout/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ?
            { Authorization: `Bearer ${session.access_token}` }
          : {}),
        },
        body: JSON.stringify({
          tier: selectedTierId,
          billingCycle,
          autoRenew,
          selectedFlexibleToolId:
            selectedTierId === 'flexible' ? selectedFlexibleToolId : undefined,
          price: targetPrice,
        }),
      });

      const sessionData = await res.json().catch(() => null);
      if (!res.ok || !sessionData)
        throw new Error(
          sessionData?.error ||
            `Could not start checkout (HTTP ${res.status}).`,
        );

      if (sessionData.url) {
        toast.dismiss();
        toast.loading('Redirecting to payment...');
        window.location.href = sessionData.url;
        return;
      }

      if (sessionData.updated === true) {
        await refresh();
        toast.dismiss();
        toast.success(
          `${activeFlexFeature.label} was added to your flexible plan.`,
        );
        setIsModalOpen(false);
        return;
      }

      // If Stripe secret key is not set, fall back to simulated sandbox upgrade
      toast.dismiss();
      toast.loading(
        `Running simulated sandbox checkout upgrade for ${selectedTier.label}...`,
      );
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const sandboxResponse = await fetch('/api/checkout/sandbox', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ?
            { Authorization: `Bearer ${session.access_token}` }
          : {}),
        },
        body: JSON.stringify({
          tier: selectedTierId,
          billingCycle,
          autoRenew,
          selectedFlexibleToolId:
            selectedTierId === 'flexible' ? selectedFlexibleToolId : undefined,
        }),
      });
      const sandboxResult = await sandboxResponse.json().catch(() => null);
      if (!sandboxResponse.ok || sandboxResult?.success !== true)
        throw new Error(
          sandboxResult?.error ||
            `Sandbox upgrade failed (HTTP ${sandboxResponse.status}).`,
        );

      // Force instant refresh of the global app context auth state
      await refresh();

      toast.dismiss();
      toast.success(
        `🎉 Sandbox Upgrade Success! Your plan was upgraded to ${selectedTier.label} successfully!`,
      );
      setIsModalOpen(false);
    } catch (err: any) {
      toast.dismiss();
      toast.error(`Payment failed: ${err?.message || 'Please try again.'}`);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleDowngradeToFree = async () => {
    if (!user) {
      toast.error('Please log in first to manage your subscription.');
      return;
    }
    const confirmed = await showConfirm(
      `Cancelling current plan would remove all benefits and features linked to this plan. This cannot be undone.`,
      {
        title: `Cancel ${PREMIUM_TIERS[premiumTier].label} plan?`,
        confirmText: 'Cancel plan',
        cancelText: 'Close',
        type: 'danger',
      },
    );

    if (confirmed) {
      try {
        toast.loading(
          'Removing plan access and cleaning up plan-only features…',
        );
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token)
          throw new Error('Sign in again to manage your plan.');
        const downgrade = await fetch('/api/subscription/cancel', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(session?.access_token ?
              { Authorization: `Bearer ${session.access_token}` }
            : {}),
          },
        });
        const downgradeResult = await downgrade.json().catch(() => null);
        if (!downgrade.ok || downgradeResult.success !== true)
          throw new Error(downgradeResult.error || 'Could not downgrade.');
        await refresh();
        toast.dismiss();
        toast.success(
          downgradeResult.billingCancellationPending ?
            'Plan access and plan-only settings were removed. Billing status will be reconciled when the connection is available.'
          : 'Plan canceled and plan-only settings removed.',
        );
      } catch (err: any) {
        toast.dismiss();
        toast.error(
          'Failed to change plan: ' + (err?.message || 'Please try again.'),
        );
      }
    }
  };

  const cancelFlexibleTool = async (toolId: string) => {
    const feature = FLEXIBLE_FEATURES.find((item) => item.id === toolId);
    if (!feature) return;
    const confirmed = await showConfirm(
      `Cancel ${feature.label}? Access will be removed immediately. Any unused time is not refunded.`,
      {
        title: `Cancel ${feature.label}?`,
        confirmText: 'Cancel tool',
        cancelText: 'Keep tool',
        type: 'danger',
      },
    );
    if (!confirmed) return;
    try {
      toast.loading(`Canceling ${feature.label}…`);
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token)
        throw new Error('Sign in again to manage your plan.');
      const response = await fetch('/api/subscription/flexible-tool/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ toolId }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.success !== true)
        throw new Error(result?.error || 'Could not cancel this tool.');
      await refresh();
      toast.dismiss();
      toast.success(
        `${feature.label} was canceled and its access has been removed.`,
      );
    } catch (error) {
      toast.dismiss();
      toast.error(
        error instanceof Error ? error.message : 'Could not cancel this tool.',
      );
    }
  };

  const formatCurrencyAmount = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  return (
    <div className='relative overflow-hidden min-h-[calc(100vh-64px)] pb-20'>
      {/* Background decoration */}
      <div className='orb orb-primary w-[600px] h-[600px] -top-60 -right-40 opacity-15' />
      <div className='orb orb-secondary w-[400px] h-[400px] bottom-20 -left-40 opacity-10' />

      <div className='container relative mx-auto px-4 sm:px-6 pt-14 max-w-7xl'>
        {/* Header */}
        <div className='text-center mb-16'>
          <div className='badge border-pw-primary/20 bg-pw-primary/10 text-pw-primary mb-4 mx-auto'>
            <Sparkles className='h-3.5 w-3.5' />
            Pricing
          </div>
          <h1 className='text-4xl sm:text-5xl font-extrabold font-display mb-4 leading-[1.1]'>
            Simple, <span className='gradient-text'>transparent</span> pricing.
          </h1>
          <p className='text-pw-muted max-w-lg mx-auto'>
            Start free, upgrade when you need more power. All plans include core{' '}
            {COMPANY.name} utilities.
          </p>
        </div>

        {/* Tier Cards */}
        <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-20'>
          {TIER_ORDER.map((tierId, i) => {
            const tier = PREMIUM_TIERS[tierId];
            const isCurrent = premiumTier === tierId;
            const isPopular = tierId === 'standard';
            const isPro = tierId === 'pro';

            return (
              <motion.div
                key={tierId}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}>
                <Card
                  className={cn(
                    'relative p-4 pb-3 flex flex-col h-full max-h-fit transition-all hover:scale-[1.02] border bg-card/40 bkblur rounded-2xl',
                    isPopular &&
                      'bg-pw-primary/5 shadow-2xl shadow-pw-primary/10 border-pw-primary',
                    isPro &&
                      'bg-pw-warning/5 shadow-2xl shadow-pw-warning/10 border-pw-warning',
                  )}>
                  {isPopular && (
                    <div
                      className='px-4 py-1 rounded-full bg-pw-primary text-white text-[10px] font-black uppercase tracking-widest shadow-lg'
                      style={{ maxWidth: 'max-content' }}>
                      Most Popular
                    </div>
                  )}

                  {/* Icon + name */}
                  <div className='flex items-center gap-3 mb-4 mt-1'>
                    <div
                      className='h-10 w-10 rounded-xl flex items-center justify-center border'
                      style={{
                        backgroundColor: `${tier.color}15`,
                        borderColor: `${tier.color}30`,
                        color: tier.color,
                      }}>
                      {TIER_ICONS[tierId]}
                    </div>
                    <div>
                      <h3 className='text-lg font-bold'>{tier.label}</h3>
                      <span
                        className='text-[9px] font-black uppercase tracking-widest'
                        style={{ color: tier.color }}>
                        {tier.badge}
                      </span>
                    </div>
                  </div>

                  {/* Price */}
                  <div className='mb-6'>
                    {tier.price.monthly === null ?
                      <div className='flex items-baseline gap-1'>
                        <span className='text-4xl font-black font-display'>
                          $0
                        </span>
                        <span className='text-sm text-pw-muted'>/forever</span>
                      </div>
                    : <div className='flex items-baseline gap-1'>
                        <span className='text-4xl font-black font-display'>
                          ${tier.price.monthly}
                        </span>
                        <span className='text-sm text-pw-muted'>/mo</span>
                      </div>
                    }

                    {isOnline &&
                      exchangeRate &&
                      currency !== 'USD' &&
                      tier.price.monthly !== null && (
                        <p className='text-xs text-pw-success font-bold font-mono mt-1'>
                          ~{' '}
                          {formatCurrencyAmount(
                            tier.price.monthly * exchangeRate,
                          )}{' '}
                          {currency} / month
                        </p>
                      )}

                    {tier.price.yearly && (
                      <p className='text-[11px] text-pw-muted mt-2.5'>
                        or ${tier.price.yearly}/year (save{' '}
                        {Math.round(
                          (1 - tier.price.yearly / (tier.price.monthly! * 12)) *
                            100,
                        )}
                        %)
                      </p>
                    )}
                  </div>

                  {/* Feature highlights */}
                  <ul className='space-y-2.5 flex-1 mb-6'>
                    <li className='flex items-center gap-2 text-xs'>
                      <CheckCircle
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 text-white',
                          tierId === 'flexible' && 'text-pw-success',
                        )}
                        style={
                          tierId === 'standard' || tierId === 'pro' ?
                            { color: tier.color }
                          : {}
                        }
                      />
                      <span>
                        {tier.maxMessages === Infinity ?
                          'Unlimited'
                        : tier.maxMessages}{' '}
                        messages
                      </span>
                    </li>
                    <li className='flex items-center gap-2 text-xs'>
                      <CheckCircle
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          tierId === 'flexible' && 'text-pw-success',
                        )}
                        style={
                          tierId === 'standard' || tierId === 'pro' ?
                            { color: tier.color }
                          : {}
                        }
                      />
                      <span>
                        {tier.maxQuizzes === Infinity ?
                          'Unlimited'
                        : tier.maxQuizzes}{' '}
                        quizzes
                      </span>
                    </li>
                    <li className='flex items-center gap-2 text-xs'>
                      <CheckCircle
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          tierId === 'flexible' && 'text-pw-success',
                        )}
                        style={
                          tierId === 'standard' || tierId === 'pro' ?
                            { color: tier.color }
                          : {}
                        }
                      />
                      <span>Up to {tier.maxExpiryDays} day expiry</span>
                    </li>
                    <li className='flex items-center gap-2 text-xs'>
                      {tier.publicInbox ?
                        <CheckCircle
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            tierId === 'flexible' && 'text-pw-success',
                          )}
                          style={
                            tierId === 'standard' || tierId === 'pro' ?
                              { color: tier.color }
                            : {}
                          }
                        />
                      : <X className='h-3.5 w-3.5 text-pw-muted/40 shrink-0' />}
                      <span
                        className={!tier.publicInbox ? 'text-pw-muted/50' : ''}>
                        Public inbox
                      </span>
                    </li>
                    <li className='flex items-center gap-2 text-xs'>
                      {tier.proTools ?
                        <CheckCircle
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 text-white',
                            tierId === 'flexible' && 'text-pw-success',
                          )}
                          style={
                            tierId === 'standard' || tierId === 'pro' ?
                              { color: tier.color }
                            : {}
                          }
                        />
                      : <X className='h-3.5 w-3.5 text-pw-muted/40 shrink-0' />}
                      <span
                        className={!tier.proTools ? 'text-pw-muted/50' : ''}>
                        Pro tools access
                      </span>
                    </li>
                  </ul>

                  {tierId === 'flexible' && isCurrent && (
                    <div className='space-y-2.5'>
                      <div className='divider mb-4' />
                      {/* Purchased Tools List */}
                      {activeFlexible.length > 0 && (
                        <div className='space-y-0.5 mb-5'>
                          <span className='text-[12px] font-bold uppercase tracking-wider text-pw-success block'>
                            Purchased Tools:
                          </span>
                          <div className='flex gap-0.5 flex-wrap'>
                            {activeFlexible.map((entitlement) => {
                              const tId = entitlement.toolId;
                              const feat = FLEXIBLE_FEATURES.find(
                                (f) => f.id === tId,
                              );
                              return (
                                <div
                                  key={tId}
                                  className='flex items-center gap-1
                                  '>
                                  <span className='min-w-0 flex-1 text-[10px] font-bold text-white tracking-wide'>
                                    ● {feat ? feat.label : tId}
                                    <span className='ml-1 font-medium text-pw-muted'>
                                      /{' '}
                                      {entitlement.billingCycle === 'monthly' ?
                                        'mo'
                                      : 'yr'}{' '}
                                      - till{' '}
                                      {new Date(
                                        entitlement?.expiresAt,
                                      ).toLocaleDateString('en-US', {
                                        hour12: true,
                                        day: '2-digit',
                                        month: 'short',
                                        year:
                                          (
                                            entitlement.billingCycle ===
                                            'yearly'
                                          ) ?
                                            'numeric'
                                          : undefined,
                                      })}
                                    </span>
                                  </span>
                                  <button
                                    type='button'
                                    onClick={() => void cancelFlexibleTool(tId)}
                                    className='grid h-5 w-5 shrink-0 place-items-center rounded-md text-pw-muted transition hover:bg-pw-danger/10 hover:text-pw-danger'
                                    aria-label={`Cancel ${feat?.label || tId}`}
                                    title={`Cancel ${feat?.label || tId}`}>
                                    <X className='h-3.5 w-3.5' />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className='space-y-1.5'>
                        <label className='text-[10px] font-bold text-pw-primary uppercase block'>
                          Select Tool
                        </label>
                        <div className='flex gap-1.5'>
                          <select
                            value={selectedFlexibleToolId}
                            onChange={(e) =>
                              setSelectedFlexibleToolId(e.target.value)
                            }
                            className='w-full h-8 px-2 bg-[#0c0d1c] border border-white/10 rounded-lg text-xs text-pw-text focus:outline-none focus:border-pw-primary cursor-pointer'>
                            <option value=''>Select Tool</option>
                            {FLEXIBLE_FEATURES.filter(
                              (feat: any) =>
                                !activeFlexibleIds.includes(feat.id),
                            ).map((feat: any) => (
                              <option
                                key={feat.id}
                                value={feat.id}
                                className='bg-[#0c0d1c]'>
                                {feat.label} (${feat.monthly}/mo)
                              </option>
                            ))}
                            {FLEXIBLE_FEATURES.filter(
                              (feat: any) =>
                                !activeFlexibleIds.includes(feat.id),
                            ).length === 0 && (
                              <option
                                value=''
                                className='bg-[#0c0d1c]'>
                                All Tools Purchased
                              </option>
                            )}
                          </select>
                          <Button
                            size='sm'
                            onClick={() => {
                              setSelectedTierId('flexible');
                              setIsModalOpen(true);
                            }}
                            disabled={
                              !selectedFlexibleToolId ||
                              FLEXIBLE_FEATURES.filter(
                                (feat: any) =>
                                  !activeFlexibleIds.includes(feat.id),
                              ).length === 0
                            }
                            className={cn(
                              'h-8 text-[10px] px-3 font-bold shrink-0 max-w-20 tracking-wide',
                              (
                                !selectedFlexibleToolId ||
                                  FLEXIBLE_FEATURES.filter(
                                    (feat: any) =>
                                      !activeFlexibleIds.includes(feat.id),
                                  ).length === 0
                              ) ?
                                'bg-white/10 text-pw-muted cursor-none opacity-80'
                              : 'btn-primary',
                            )}>
                            Get
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CTA */}
                  <Button
                    disabled={isCurrent && tierId === 'free'}
                    onClick={() => {
                      if (isCurrent && tierId !== 'free') {
                        void handleDowngradeToFree();
                        return;
                      }
                      if (tierId === 'free' && premiumTier !== 'free') {
                        void handleDowngradeToFree();
                        return;
                      }
                      if (
                        tierId === 'flexible' &&
                        !selectedFlexibleToolId &&
                        availableFlexibleTools.length > 0
                      ) {
                        setSelectedFlexibleToolId(availableFlexibleTools[0].id);
                      }
                      setSelectedTierId(tierId);
                      setIsModalOpen(true);
                    }}
                    className={cn(
                      'w-full h-10 font-bold text-sm gap-2 transition-all relative mt-auto',
                      isCurrent && tierId === 'free' ?
                        'bg-white/10 text-pw-muted cursor-default border border-white/10'
                      : isPopular ? 'btn-primary shadow-xl shadow-pw-primary/20'
                      : 'bg-white/5 border border-white/10 hover:bg-white/10 text-pw-text',
                      isPro && 'btn-premium',
                    )}>
                    {isCurrent && tierId !== 'free' ?
                      'Cancel Plan'
                    : (
                      premiumTier !== 'free' && !isCurrent && tierId !== 'free'
                    ) ?
                      'View Plan'
                    : isCurrent ?
                      'Current Plan'
                    : tierId === 'free' ?
                      'Go Free'
                    : tierId === 'pro' ?
                      <>
                        Become Pro
                        <Rocket className='h-4 w-4' />
                      </>
                    : <>
                        Upgrade <ArrowRight className='h-4 w-4' />
                      </>
                    }
                  </Button>

                  {isCurrent  && currentPlanActive && currentPlanRemaining && activeFlexible.length < 2 && (
                    <p className='mt-[-6px] px-2  w-full text-[11px] font-medium text-pw-muted gap-1 items-center justify-center flex text-center'>
                      {currentPlanRemaining}
                    </p>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </div>

        <div className='mb-20 space-y-8'>
          <h2 className='text-3xl font-extrabold font-display text-center'>
            Plan Benefits <span className='gradient-text'>per Tool.</span>
          </h2>
          <p className='text-center text-pw-muted text-sm max-w-xl mx-auto'>
            Review exactly what each subscription tier unlocks across our core
            utilities.
          </p>

          <div className='grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto'>
            {TOOL_BENEFITS.map((tool) => {
              const ToolIcon = tool.icon;
              return (
                <Card
                  key={tool.id}
                  className='p-6 bg-white/[0.01] border border-white/5 space-y-2 rounded-2xl hover:border-white/10 transition-all'>
                  <h4
                    className={cn(
                      'font-bold text-sm flex items-center gap-1.5',
                      tool.textColor,
                    )}>
                    <ToolIcon className='h-4 w-4' /> {tool.title}
                  </h4>
                  <p className='text-xs text-pw-muted leading-relaxed'>
                    <span className='font-bold text-white'>Free:</span>{' '}
                    {tool.free} <br />
                    <span className={cn('font-bold', tool.textColor)}>
                      Premium:
                    </span>{' '}
                    {tool.premium}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Feature Comparison Table */}
        <div className='mb-20'>
          <h2 className='text-2xl font-bold font-display text-center mb-8'>
            Feature Comparison
          </h2>
          <Card className='card-glow overflow-hidden'>
            <div className='overflow-x-auto'>
              <table className='w-full text-sm'>
                <thead>
                  <tr className='border-b border-white/10'>
                    <th className='text-left p-4 text-pw-muted font-bold uppercase text-[10px] tracking-widest'>
                      Feature
                    </th>
                    {TIER_ORDER.map((t) => (
                      <th
                        key={t}
                        className='p-4 text-center font-bold uppercase text-[10px] tracking-widest'
                        style={{ color: PREMIUM_TIERS[t].color }}>
                        {PREMIUM_TIERS[t].label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {FEATURES.map((feat, i) => (
                    <tr
                      key={feat.label}
                      className={cn(
                        'border-b border-white/5',
                        i % 2 === 0 ? 'bg-white/[0.02]' : '',
                      )}>
                      <td className='p-4 font-medium text-pw-text'>
                        {feat.label}
                      </td>
                      {TIER_ORDER.map((t) => {
                        const val = feat.tiers[t];
                        return (
                          <td
                            key={t}
                            className='p-4 text-center'>
                            {typeof val === 'boolean' ?
                              val ?
                                <CheckCircle className='h-4 w-4 text-pw-success mx-auto' />
                              : <X className='h-4 w-4 text-pw-muted/30 mx-auto' />

                            : <span className='text-xs font-mono font-bold text-pw-text'>
                                {val}
                              </span>
                            }
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* FAQ / Bottom CTA */}
        <div className='text-center'>
          <p className='text-sm text-pw-muted'>
            Questions? Reach out at{' '}
            <a
              href={`mailto:${COMPANY.supportEmail}`}
              className='text-pw-primary hover:underline font-medium'>
              {COMPANY.supportEmail}
            </a>
          </p>
        </div>
      </div>

      <Dialog
        open={isModalOpen}
        onOpenChange={setIsModalOpen}>
        <DialogContent className='w-[95%] bg-[#0c0d1c]/65 bkblur border border-white/5 rounded-[25px] shadow-2xl overflow-y-auto max-h-[95vh] custom-scrollbar text-pw-text pt-0'>
          {selectedTier && (
            <div className='space-y-5'>
              <DialogHeader>
                <div className='flex items-center gap-3 pt-6 flex-wrap'>
                  <div
                    className='h-12 w-12 rounded-xl flex items-center justify-center border shadow-xl'
                    style={{
                      backgroundColor: `${selectedTier.color}15`,
                      boxShadow: `0px 1px 15px ${selectedTier.color}15`,
                      borderColor: `${selectedTier.color}30`,
                      color: selectedTier.color,
                    }}>
                    {TIER_ICONS[selectedTierId as PremiumTier]}
                  </div>
                  <div className='max-w-[90%]'>
                    <DialogTitle className='text-xl font-extrabold font-display'>
                      Unlock {selectedTier.label}
                    </DialogTitle>
                    <DialogDescription className='text-pw-muted text-xs leading-tight'>
                      Gain instant access to premium features & elevated limits
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              {/* Billing Cycle Selector */}
              {selectedTier.price.yearly && (
                <div className='bg-white/5 nav-glass rounded-full flex items-center justify-between h-9 flex-wrap shadow-sm'>
                  <button
                    onClick={() => setBillingCycle('monthly')}
                    className={cn(
                      'flex-1 py-2 text-center text-xs font-semibold rounded-full transition-all h-10 text-base shadow-lg',
                      billingCycle === 'monthly' ? `text-black shadow-xl` : (
                        'text-pw-muted hover:text-pw-text'
                      ),
                    )}
                    style={{
                      backgroundColor: `${billingCycle === 'monthly' ? selectedTier.color : ''}`,
                    }}>
                    Monthly
                  </button>
                  <button
                    onClick={() => setBillingCycle('yearly')}
                    className={cn(
                      'flex-1 py-2 text-center text-base font-semibold rounded-full transition-all flex items-center h-10 justify-center gap-1.5 shadow-lg',
                      billingCycle === 'yearly' ? `text-black shadow-xl` : (
                        'text-pw-muted hover:text-pw-text'
                      ),
                    )}
                    style={{
                      backgroundColor: `${billingCycle === 'yearly' ? selectedTier.color : ''}`,
                    }}>
                    Yearly
                    <span className='px-1.5 py-0.5 rounded-lg bg-pw-success text-[8px] font-black uppercase tracking-wider text-black'>
                      Save{' '}
                      {selectedTierId === 'flexible' ?
                        Math.round(
                          (1 -
                            displayYearlyPrice / (displayMonthlyPrice * 12)) *
                            100,
                        )
                      : 16}
                      %
                    </span>
                  </button>
                </div>
              )}

              {/* Price Calculation Card */}
              <div className='p-2 pt-4 flex flex-col items-center justify-center text-center'>
                <div>
                  <span className='text-xs text-pw-muted uppercase font-bold tracking-widest block'>
                    Total Checkout Price
                  </span>
                  <p className='text-3xl font-extrabold font-display text-white block flex items-center'>
                    {billingCycle === 'monthly' ?
                      <>
                        <span>
                          ${formatCurrencyAmount(displayMonthlyPrice)}
                        </span>
                        <span className='text-sm'>/mo</span>
                      </>
                    : <>
                        <span>${formatCurrencyAmount(displayYearlyPrice)}</span>
                        <span className='text-sm'>/yr</span>
                      </>
                    }
                  </p>
                </div>

                {isOnline &&
                  exchangeRate &&
                  currency !== 'USD' &&
                  displayMonthlyPrice && (
                    <div className='mt-1.5'>
                      <span className='text-xs text-pw-success font-bold font-mono block'>
                        ~{' '}
                        {billingCycle === 'monthly' ?
                          `${formatCurrencyAmount(displayMonthlyPrice * exchangeRate)} ${currency} / month`
                        : `${formatCurrencyAmount(displayYearlyPrice * exchangeRate)} ${currency} / year`
                        }
                      </span>
                    </div>
                  )}
              </div>
              <div className='divider m-0 mb-4' />

              {selectedTierId === 'flexible' && (
                <div className='space-y-1'>
                  <label className='text-xs font-bold text-pw-muted uppercase block px-1 mt-1'>
                    Flexible Tools
                  </label>
                  <select
                    value={selectedFlexibleToolId}
                    onChange={(e) => setSelectedFlexibleToolId(e.target.value)}
                    className='w-full h-11 px-3 bg-[#0c0d1c] border border-white/10 rounded-xl text-xs text-pw-text focus:outline-none focus:border-pw-primary cursor-pointer'>
                    <option value=''>Select Tool</option>
                    {FLEXIBLE_FEATURES.filter(
                      (feat: any) => !activeFlexibleIds.includes(feat.id),
                    ).map((feat: any) => (
                      <option
                        key={feat.id}
                        value={feat.id}
                        className='bg-[#0c0d1c] py-2'>
                        {feat.label} ($
                        {formatCurrencyAmount(feat[billingCycle])}/
                        {billingCycle === 'monthly' ? 'mo' : 'yr'})
                      </option>
                    ))}
                    {FLEXIBLE_FEATURES.filter(
                      (feat: any) => !activeFlexibleIds.includes(feat.id),
                    ).length === 0 && (
                      <option
                        value=''
                        className='bg-[#0c0d1c]'>
                        All Tools Already Unlocked
                      </option>
                    )}
                  </select>
                  <p className='px-1 text-[10px] text-white/75 leading-relaxed mt-[-2px]'>
                    The flexible plan allows you to pay only for the tools you
                    need.
                  </p>
                </div>
              )}

              {selectedTierId !== 'flexible' && (
                <p className='text-[10px] text-white/75 leading-relaxed mt-1'>
                  {selectedTier.description}
                </p>
              )}

              <label className='flex cursor-pointer items-start gap-3 px-2'>
                <span className='min-w-0'>
                  <span className='flex gap-2 items-center text-xs font-bold text-pw-text'>
                    <input
                      type='checkbox'
                      checked={autoRenew}
                      onChange={(event) => setAutoRenew(event.target.checked)}
                      className='h-4 w-4 accent-pw-primary rounded-[20px]'
                      style={{
                        accentColor: selectedTier.color,
                      }}
                    />
                    Automatically renew plan
                  </span>
                  <span className='mt-1 block text-[10px] leading-relaxed text-pw-muted'>
                    {autoRenew ?
                      `Subscription will renew ${billingCycle || 'monthly'}, until you cancel.`
                    : `Subscription will not renew after this ${billingCycle === 'monthly' ? 'month' : 'year'}.`
                    }
                  </span>
                </span>
              </label>

              {/* Checkout Controls */}
              <DialogFooter className='pt-5 gap-2 rounded-[25px] min-w-full flex flex-wrap'>
                <button
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSimulating}
                  className='flex-1 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-xs font-bold text-pw-muted hover:text-pw-text transition-all'>
                  {isBlockedByActivePlan(selectedTierId || 'free') ?
                    'Close'
                  : 'Cancel'}
                </button>
                {!isBlockedByActivePlan(selectedTierId || 'free') && (
                  <button
                    onClick={handleCheckout}
                    disabled={
                      (isLoggedIn &&
                        selectedTierId === 'flexible' &&
                        !selectedFlexibleToolId.trim()) ||
                      isSimulating ||
                      isBlockedByActivePlan(selectedTierId || 'free')
                    }
                    className='flex-1 py-2.5 rounded-xl btn-primary text-xs font-bold text-white transition-all flex items-center justify-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-80'
                    style={{
                      background: selectedTier.color,
                      color:
                        (
                          selectedTierId === 'flexible' ||
                          selectedTierId === 'pro'
                        ) ?
                          'black'
                        : undefined,
                    }}>
                    {isSimulating ? 'Processing...' : `Subscribe`}
                  </button>
                )}

                {isBlockedByActivePlan(selectedTierId || 'free') && (
                  <p className='text-pw-muted text-xs px-1 text-center w-full min-w-full'>
                    <button
                      className='hover:underline cursor-pointer font-bold text-white tracking-wide bg-transparent'
                      style={{
                        color: selectedTier.color,
                      }}
                      onClick={() => void handleDowngradeToFree()}>
                      Cancel
                    </button>{' '}
                    current plan to be able to subscribe for a new plan.
                  </p>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
