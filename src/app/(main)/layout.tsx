'use client';

import { Navbar, Footer, usePageLayout } from '@/components/layout';
import { cn } from '@/lib/utils';
import { useEffect } from 'react';
import { useAppContext } from '@/context/AppContext';
import { PRO_APPEARANCE } from '@ping-world/config';
import { createBrowserPreferencesPort } from '@ping-world/platform-web/preferences';
import { resolveTier, tierAtLeast } from '@/lib/config/premium';
import { applyProAppearanceToDocument } from '@/lib/platform/pro-appearance';
import NotificationPresence from '@/components/notifications/NotificationPresence';
import InAppNotificationToast from '@/components/notifications/InAppNotificationToast';
import RelatedTools from '@/components/tools/RelatedTools';

function LayoutContent({ children }: { children: React.ReactNode }) {
  const { hideNavbar, hideFooter, paddingTop } = usePageLayout();
  const { premiumTier } = useAppContext();
  const hasProAppearance = tierAtLeast(
    premiumTier,
    resolveTier(PRO_APPEARANCE.minimumTier),
  );

  useEffect(() => {
    const preferencesPort = createBrowserPreferencesPort();
    let active = true;
    const apply = async () => {
      const preferences = await preferencesPort.load();
      if (active) applyProAppearanceToDocument(preferences, hasProAppearance);
    };
    const handlePreferenceChange = () => void apply();
    void apply();
    window.addEventListener('pw_platform_preferences', handlePreferenceChange);
    return () => {
      active = false;
      window.removeEventListener('pw_platform_preferences', handlePreferenceChange);
    };
  }, [hasProAppearance]);

  return (
    <>
      <NotificationPresence />
      <InAppNotificationToast />
      {!hideNavbar && <Navbar />}
      <main className={cn('flex-1 transition-all duration-300', paddingTop)}>
        {children}
        {!hideNavbar && <RelatedTools />}
      </main>
      {!hideFooter && <Footer />}
    </>
  );
}

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <LayoutContent>{children}</LayoutContent>;
}
