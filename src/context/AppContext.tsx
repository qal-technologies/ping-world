'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { activeFlexibleEntitlements, normalizeFlexibleToolId, resolveTier, tierAtLeast, type FlexibleFeature, type PremiumTier,FLEXIBLE_FEATURES, } from '@/lib/config/premium';
import { HybridStorage } from '@/lib/storage-utils';
import { createBrowserPreferencesPort } from '@ping-world/platform-web/preferences';
import { PRO_APPEARANCE } from '@ping-world/config/appearance';
import { colorRoles, createPwColorStore } from '@ping-world/pw-color';
import type { User } from '@supabase/supabase-js';

// ─── Types ──────────────────────────────────────────────────────
export interface AppContextValue {
  /** Current Supabase user, null if not logged in */
  user: User | null;
  /** Resolved display username */
  username: string;
  /** Whether user is authenticated */
  isLoggedIn: boolean;
  /** Current premium tier */
  premiumTier: PremiumTier;
  /** Specific tools unlocked under flexible plan */
  purchasedTools: string[];
  /** Shorthand: any paid tier */
  isPremium: boolean;
  /** Network connectivity */
  isOnline: boolean;
  /** Initial loading phase in progress */
  isLoading: boolean;
  /** Whether HybridStorage has residue data for offline use */
  hasCache: boolean;
  /** Reload user session (call after login/logout) */
  refresh: () => Promise<void>;
  /** Check if a specific paid tool/feature is unlocked */
  isFeatureUnlocked: (featureId: string ) => boolean;
  /**Avatar url for display profile */
  dp: string;
}

// ─── Context ────────────────────────────────────────────────────
const AppContext = createContext<AppContextValue | null>(null);

// ─── Provider ───────────────────────────────────────────────────
export function AppProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [username, setUsername] = useState('');
  const [premiumTier, setPremiumTier] = useState<PremiumTier>('free');
  const [purchasedTools, setPurchasedTools] = useState<string[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [hasCache, setHasCache] = useState(false);
  const [dp, setDp] = useState('');
  const hasLoadedSession = useRef(false);

  // ── Online / offline detection
  //Suppress initial visit online toast and check for prior visits
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hasVisited = localStorage.getItem('pw_has_visited');
      if (!hasVisited) {
        localStorage.setItem('pw_has_visited', 'true');
      }
    }

    const handleOnline = () => {
      setIsOnline(true);
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    // Set initial state
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    // Initial browser connectivity is an intentional state sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsOnline(online);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // ── Cache check
  const checkCache = useCallback(async () => {
    try {
      const cached = await HybridStorage.getCacheCounts();
      setHasCache(Object.values(cached).some((count) => count > 0));
    } catch {
      setHasCache(false);
    }
  }, []);

  // ── Session loader
  const loadSession = useCallback(async () => {
    if (!hasLoadedSession.current) setIsLoading(true);
    try {
      let {
        data: { session: authSession },
      } = await supabase.auth.getSession();
      let authUser = authSession?.user || null;
      // Auth JWT claims can lag behind a completed Stripe webhook. Refresh the
      // account record online so app_metadata reflects the server's latest tier.
      if (
        authSession &&
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        isOnline
      ) {
        try {
          const { data, error } = await supabase.auth.getUser();
          if (!error && data.user) authUser = data.user;
        } catch {
          /* retain the locally cached session while offline */
        }
      }
      if (authUser) {
        if (!authUser.email_confirmed_at) {
          await supabase.auth.signOut({ scope: 'local' });
          await HybridStorage.setUserId('guest');
          setUser(null);
          setUsername('');
          setDp('');
          setPremiumTier('free');
          setPurchasedTools([]);
          return;
        }
        // Older accounts may have a base64 avatar stored in user_metadata,
        // which is embedded in Supabase JWTs and can make local API requests
        // fail with 431. Remove the oversized claim once, then refresh the
        // user object/session before the app starts making authenticated calls.
        const metadataAvatar = authUser.user_metadata?.avatar_url;
        const metadataPicture = authUser.user_metadata?.picture;
        if (isOnline && [metadataAvatar, metadataPicture].some((value) => typeof value === 'string' && /^data:image\//i.test(value))) {
          try {
            const { data: updated, error } = await supabase.auth.updateUser({
              data: {
                ...(typeof metadataAvatar === 'string' && /^data:image\//i.test(metadataAvatar) ? { avatar_url: null } : {}),
                ...(typeof metadataPicture === 'string' && /^data:image\//i.test(metadataPicture) ? { picture: null } : {}),
              },
            });
            if (!error && updated.user) authUser = updated.user;
            if (!error) {
              const { data: refreshedSession } = await supabase.auth.getSession();
              if (refreshedSession.session) authSession = refreshedSession.session;
            }
          } catch {
            // Keep loading the account; routes will show actionable auth errors.
          }
        }
        await HybridStorage.setUserId(authUser.id);
        setUser(authUser);
        const meta = authUser.user_metadata ?? {};
        setUsername(meta.username || 'user');
        let profileAvatar = typeof meta.avatar_url === 'string' && !/^data:image\//i.test(meta.avatar_url) ? meta.avatar_url : '';
        if (!profileAvatar && isOnline) {
          try {
            const { data: profile } = await supabase.from('profiles').select('avatar_url').eq('id', authUser.id).maybeSingle();
            if (typeof profile?.avatar_url === 'string') profileAvatar = profile.avatar_url;
          } catch { /* Avatar display must not block session initialization. */ }
        }
        setDp(profileAvatar);
        // Billing tier is server-managed app metadata. User metadata is editable
        // by the account holder and must not grant paid-only controls.
        const accessMeta = authUser.app_metadata ?? {};
        const resolved = resolveTier(accessMeta.tier);
        const flexibleEntitlements = resolved === 'flexible' ? activeFlexibleEntitlements(accessMeta) : [];
        const expiry =
          typeof accessMeta.tier_expires_at === 'string' ?
            Date.parse(accessMeta.tier_expires_at)
          : Number.NaN;
        const tierIsActive = resolved === 'flexible'
          ? flexibleEntitlements.length > 0
          : Number.isFinite(expiry) && expiry > Date.now();
        setPremiumTier(tierIsActive ? resolved : 'free');
        const tools = resolved === 'flexible'
          ? flexibleEntitlements.map((entry) => entry.toolId)
          : tierIsActive ? accessMeta.purchased_tools || [] : [];
        setPurchasedTools(Array.isArray(tools) ? tools : [tools]);

        try {
          // Firebase is an optional bridge. Avoid requests that can only fail
          // when the client-side Firebase app is not configured in this deploy.
          if (
            !process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
            !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
            !process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
            !isOnline
          )
            throw new Error(
              'Firebase client is not configured or no internet connection.',
            );
          if (!authSession?.access_token)
            throw new Error('No Supabase access token is available.');
          const res = await fetch('/api/auth/firebase-token', {
            method: 'POST',
            headers: { Authorization: `Bearer ${authSession.access_token}` },
            credentials: 'omit',
          });
          if (!res.ok)
            throw new Error(`Firebase bridge returned ${res.status}.`);
          const data = await res.json();
          if (data.firebaseToken) {
            const { signInWithCustomToken } = await import('firebase/auth');
            const { auth: firebaseAuth } = await import('@/lib/firebase');
            await signInWithCustomToken(firebaseAuth, data.firebaseToken);
            console.log(
              '[Firebase Auth Bridge] Signed into Firebase with Supabase UID successfully!',
            );
          }
        } catch (firebaseErr) {
          if (process.env.NEXT_PUBLIC_FIREBASE_API_KEY)
            console.warn(
              '[Firebase Auth Bridge] Session bridging was bypassed or failed:',
              firebaseErr,
            );
        }
      } else {
        await HybridStorage.setUserId('guest');
        setUser(null);
        setUsername('');
        setDp('');
        setPremiumTier('free');
        setPurchasedTools([]);

        try {
          if (
            !process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
            !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
            !process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
            !isOnline
          )
            throw new Error(
              'Firebase client is not configured or no internet connection.',
            );
          const { signInAnonymously } = await import('firebase/auth');
          const { auth: firebaseAuth } = await import('@/lib/firebase');
          await signInAnonymously(firebaseAuth);
        } catch (firebaseErr) {
          if (process.env.NEXT_PUBLIC_FIREBASE_API_KEY)
            console.warn(
              '[Firebase Auth Bridge] Anonymous authentication fallback was bypassed or failed:',
              firebaseErr,
            );
        }
      }
    } catch (err) {
      console.error(
        '[loadSession] Error occurred during auth initialization:',
        err,
      );
      await HybridStorage.setUserId('guest');
      setUser(null);
    } finally {
      hasLoadedSession.current = true;
      setIsLoading(false);
      void HybridStorage.flushPendingResponses();
    }
  }, []);

  const isFeatureUnlocked = useCallback(
    (featureId: string): boolean => {
      if (premiumTier === 'pro' || premiumTier === 'standard') return true;
      if (premiumTier === 'flexible') {
        // Route aliases resolve here so all feature gates agree with the
        // canonical flexible-plan IDs written after the rename.
        const canonicalFeature = normalizeFlexibleToolId(featureId);
        return canonicalFeature !== null && purchasedTools.includes(canonicalFeature);
      }
      return false;
    },
    [premiumTier, purchasedTools],
  );

  useEffect(() => {
    // Session bootstrap must begin when the provider mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSession().then(() => {
      void HybridStorage.cleanupExpiredItems();
      void checkCache();
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadSession();
    });
    return () => subscription.unsubscribe();
  }, [loadSession, checkCache]);

  useEffect(() => {
    let active = true;
    const preferencesPort = createBrowserPreferencesPort();
    const applyStyle = (
      styleConfig: (typeof PRO_APPEARANCE.styles)[number],
      navigationStyle: string,
      effectStyle: string,
      backgroundImage: string | null,
      densityOverride?: string,
    ) => {
      const root = document.documentElement;
      root.dataset.pwProStyle = styleConfig.id;
      root.dataset.pwProDensity = densityOverride ?? styleConfig.density;
      root.dataset.pwProLayout = densityOverride === "compact" ? "compact" : styleConfig.layout;
      root.dataset.pwProNavigation = navigationStyle;
      root.dataset.pwProEffects = effectStyle;
      root.style.setProperty('--pw-logo-filter', styleConfig.logoFilter);

      const colorStore = createPwColorStore(styleConfig.id);
      for (const role of colorRoles) {
        colorStore.setColor(role, styleConfig[role]);
      }
      colorStore.setGradient({
        angle: 135,
        stops: [styleConfig.primary, styleConfig.secondary],
      });
      for (const [variable, value] of Object.entries(colorStore.getCssVariables())) {
        root.style.setProperty(variable, value);
      }

      if (backgroundImage) {
        root.dataset.pwProBackground = 'custom';
        root.style.setProperty('--pw-pro-background-image', `url("${backgroundImage}")`);
      } else {
        delete root.dataset.pwProBackground;
        root.style.removeProperty('--pw-pro-background-image');
      }
    };

    const applyAppearance = () => {
      // Public creator pages must never inherit the current visitor's Pro theme.
      // Until an owner-selected public theme is resolved server-side, use the
      // standard Ping World appearance for every public profile experience.
      if (pathname?.startsWith('/u/') || pathname?.startsWith('/quiz/') || pathname?.startsWith('/q/')) {
        const defaultStyle = PRO_APPEARANCE.styles.find(
          (item) => item.id === PRO_APPEARANCE.defaultStyle,
        ) ?? PRO_APPEARANCE.styles[0];
        applyStyle(defaultStyle, 'standard', 'none', null);
        return;
      }

      void preferencesPort.load().then((preferences) => {
        if (!active) return;
        const hasProAppearance = tierAtLeast(premiumTier, resolveTier(PRO_APPEARANCE.minimumTier));
        const savedStyleId = preferences.appearance.proStyle;
        const legacyStyleAliases: Readonly<Record<string, string>> = {
          violet: "classic",
          cyan: "blue",
          amber: "orange",
          compact: "classic",
        };
        const styleId = hasProAppearance
          ? legacyStyleAliases[savedStyleId] ?? savedStyleId
          : PRO_APPEARANCE.defaultStyle;
        const styleConfig = PRO_APPEARANCE.styles.find((item) => item.id === styleId)
          ?? PRO_APPEARANCE.styles[0];

        applyStyle(
          styleConfig,
          hasProAppearance ? preferences.appearance.navigationStyle : 'standard',
          hasProAppearance ? preferences.appearance.effectStyle : 'none',
          hasProAppearance ? preferences.appearance.backgroundImageDataUrl : null,
          hasProAppearance && preferences.appearance.density !== "system"
            ? preferences.appearance.density
            : styleConfig.density,
        );
      }).catch(() => {
        if (!active) return;
        const defaultStyle = PRO_APPEARANCE.styles.find(
          (item) => item.id === PRO_APPEARANCE.defaultStyle,
        ) ?? PRO_APPEARANCE.styles[0];
        applyStyle(defaultStyle, 'standard', 'none', null);
      });
    };

    applyAppearance();
    window.addEventListener('pw_platform_preferences', applyAppearance);
    return () => {
      active = false;
      window.removeEventListener('pw_platform_preferences', applyAppearance);
    };
  }, [premiumTier, pathname]);

  const value: AppContextValue = {
    user,
    username,
    isLoggedIn: !!user,
    premiumTier,
    purchasedTools,
    isPremium: premiumTier !== 'free',
    isOnline,
    dp,
    isLoading,
    hasCache,
    refresh: loadSession,
    isFeatureUnlocked,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// ─── Hook ───────────────────────────────────────────────────────
export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside <AppProvider>');
  return ctx;
}
