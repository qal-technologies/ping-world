'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useNavigoRouter } from '@/lib/navigo';
import {
  Settings,
  User,
  Shield,
  HardDrive,
  Bell,
  LogOut,
  RefreshCw,
  Trash2,
  Mail,
  Smartphone,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FilePickerButton } from '@/components/ui/file-picker';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { DEFAULT_PREFERENCES, normalizePreferences } from '@ping-world/core';
import type { UserPreferences, ProInterfaceStyle, ProNavigationStyle, ProEffectStyle } from '@ping-world/core';
import { PRO_APPEARANCE } from '@ping-world/config';
import { resolveTier, tierAtLeast } from '@/lib/config/premium';
import { createBrowserPreferencesPort } from '@ping-world/platform-web/preferences';
import { encodeImageAsWebP } from '@ping-world/platform-web';
import { useAppContext } from '@/context/AppContext';
import { useAppModal } from '@/components/ui/AppModalProvider';
import { Navigo } from '@/lib/navigo';
import { supabase } from '@/lib/supabase';
import { HybridStorage } from '@/lib/storage-utils';
import { cn } from '@/lib/utils';
import AccountTab from '@/components/settings/AccountTab';
import SecurityTab from '@/components/settings/SecurityTab';
import {
  requestWebNotificationPermission,
  subscribeToWebPush,
  unsubscribeFromWebPush,
} from '@/lib/notifications/web-push';

function SettingsContent() {
  const { user, username, refresh, premiumTier } = useAppContext();
  const isPremium = tierAtLeast(premiumTier, resolveTier('flexible'));
  const hasProAppearance = tierAtLeast(premiumTier, resolveTier(PRO_APPEARANCE.minimumTier));
  const router = useNavigoRouter();
  const searchParams = useSearchParams();
  const { showConfirm, showPrompt } = useAppModal();

  // Route tab params sync
  const tabParam = searchParams.get('tab') || 'account';
  const [activeTab, setActiveTab] = useState<string>(tabParam);

  useEffect(() => {
    if (
      tabParam &&
      ['account', 'security', 'storage', 'preferences'].includes(tabParam)
    ) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (newTab: string) => {
    setActiveTab(newTab);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', newTab);
    router.push(`/settings?${params.toString()}`);
  };

  // Form states
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');

  // Storage / Cache stats
  const [cacheCounts, setCacheCounts] = useState<{
    quizzes: number;
    messages: number;
    documents: number;
  }>({
    quizzes: 0,
    messages: 0,
    documents: 0,
  });
  const [isSyncingStorage, setIsSyncingStorage] = useState(false);

  // Preferences & Push Notification states
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyAssessmentResponses, setNotifyAssessmentResponses] =
    useState(true);
  const [notifyWebPush, setNotifyWebPush] = useState(false);
  const [inAppPosition, setInAppPosition] = useState<'top' | 'bottom'>('top');
  const [inAppSound, setInAppSound] = useState(true);
  const [inAppHaptics, setInAppHaptics] = useState(true);
  const preferencesPort = useMemo(() => createBrowserPreferencesPort(), []);
  const [platformPreferences, setPlatformPreferences] = useState<UserPreferences>(() => normalizePreferences(DEFAULT_PREFERENCES));
  const selectedProStyle = PRO_APPEARANCE.styles.find((style) => style.id === platformPreferences.appearance.proStyle) ?? PRO_APPEARANCE.styles[0];
  const [publicInboxAppearance, setPublicInboxAppearance] = useState<string>(() => {
    const saved = user?.user_metadata?.public_inbox_appearance;
    return typeof saved === 'string' && PRO_APPEARANCE.styles.some((style) => style.id === saved)
      ? saved
      : 'default';
  });
  const [isUpdatingPush, setIsUpdatingPush] = useState(false);
  const [pushPermission, setPushPermission] =
    useState<NotificationPermission>('default');

  useEffect(() => {
    const saved = user?.user_metadata?.public_inbox_appearance;
    setPublicInboxAppearance(
      typeof saved === 'string' && PRO_APPEARANCE.styles.some((style) => style.id === saved)
        ? saved
        : 'default',
    );
  }, [user?.id, user?.user_metadata?.public_inbox_appearance]);

  useEffect(() => {
    let active = true;
    void preferencesPort.load().then((value) => {
      if (!active) return;
      setPlatformPreferences(value);
      setInAppSound(value.feedback.soundEnabled);
      setInAppHaptics(value.feedback.hapticsEnabled);
    });
    return () => { active = false; };
  }, [preferencesPort]);

  const notificationStorageKey = user?.id ? `pw_settings_${user.id}` : '';
  const persistNotificationPreference = async (
    key: 'email' | 'webPush' | 'assessmentResponses',
    value: boolean,
  ) => {
    if (!user?.id) return;
    const current = (() => {
      try {
        return {
          ...(user.user_metadata?.notification_preferences || {}),
          ...JSON.parse(localStorage.getItem(notificationStorageKey) || '{}'),
        };
      } catch {
        return user.user_metadata?.notification_preferences || {};
      }
    })();
    const next = { ...current, [key]: value };
    try {
      localStorage.setItem(notificationStorageKey, JSON.stringify(next));
    } catch {
      toast.error('Could not save this preference on this device.');
      return;
    }
    if (key === 'webPush') return;
    const { error } = await supabase.auth.updateUser({
      data: {
        notification_preferences: {
          ...(user.user_metadata?.notification_preferences || {}),
          [key]: value,
        },
      },
    });
    if (error)
      console.warn(
        '[Settings] Preference remains saved locally:',
        error.message,
      );
  };

  const persistInAppPosition = async (value: 'top' | 'bottom') => {
    if (!user?.id) return;
    setInAppPosition(value);
    try {
      const current = JSON.parse(
        localStorage.getItem(notificationStorageKey) || '{}',
      );
      localStorage.setItem(
        notificationStorageKey,
        JSON.stringify({ ...current, inAppPosition: value }),
      );
    } catch {
      toast.error('Could not save notification placement on this device.');
      return;
    }
    const { error } = await supabase.auth.updateUser({
      data: {
        notification_preferences: {
          ...(user.user_metadata?.notification_preferences || {}),
          inAppPosition: value,
        },
      },
    });
    if (error)
      console.warn(
        '[Settings] Notification placement remains saved locally:',
        error.message,
      );
    window.dispatchEvent(new Event('pw_notification_preferences'));
  };

  const persistInAppEffect = async (
    key: 'inAppSound' | 'inAppHaptics',
    value: boolean,
  ) => {
    if (!user?.id) return;
    const nextPlatformPreferences = normalizePreferences({
      ...platformPreferences,
      feedback: {
        ...platformPreferences.feedback,
        [key === 'inAppSound' ? 'soundEnabled' : 'hapticsEnabled']: value,
      },
    });
    try {
      await preferencesPort.save(nextPlatformPreferences);
      setPlatformPreferences(nextPlatformPreferences);
      if (key === 'inAppSound') setInAppSound(value);
      else setInAppHaptics(value);
      window.dispatchEvent(new Event('pw_platform_preferences'));
    } catch {
      toast.error('Could not save this device preference.');
      return;
    }
    try {
      const current = JSON.parse(
        localStorage.getItem(notificationStorageKey) || '{}',
      );
      localStorage.setItem(
        notificationStorageKey,
        JSON.stringify({ ...current, [key]: value }),
      );
    } catch {
      toast.error('Could not save the alert preference on this device.');
      return;
    }
    const { error } = await supabase.auth.updateUser({
      data: {
        notification_preferences: {
          ...(user.user_metadata?.notification_preferences || {}),
          [key]: value,
        },
      },
    });
    if (error)
      console.warn(
        '[Settings] Alert preference remains saved locally:',
        error.message,
      );
    window.dispatchEvent(new Event('pw_notification_preferences'));
  };

  const persistLocalProcessingPreference = async (value: boolean) => {
    const next = normalizePreferences({
      ...platformPreferences,
      privacy: { ...platformPreferences.privacy, preferLocalProcessing: value },
    });
    try {
      await preferencesPort.save(next);
      setPlatformPreferences(next);
      window.dispatchEvent(new Event('pw_platform_preferences'));
    } catch {
      toast.error('Could not save the local-processing preference on this device.');
    }
  };

  const persistProAppearance = async (
    patch: Partial<UserPreferences['appearance']>,
  ) => {
    if (!hasProAppearance) {
      toast.error('The Worldscapes is available on the Pro plan.');
      return;
    }
    const next = normalizePreferences({
      ...platformPreferences,
      appearance: { ...platformPreferences.appearance, ...patch },
    });
    try {
      await preferencesPort.save(next);
      setPlatformPreferences(next);
      window.dispatchEvent(new Event('pw_platform_preferences'));
      toast.success('Pro interface updated.');
    } catch {
      toast.error('Could not save your Pro interface preference.');
    }
  };

  const persistProStyle = async (style: ProInterfaceStyle) =>
    persistProAppearance({ proStyle: style });

  /** Save a visitor-facing board theme; the public API rechecks the owner's Pro entitlement. */
  const persistPublicInboxAppearance = async (value: string | null) => {
    if (!user?.id) return;
    if (!hasProAppearance) {
      toast.error('Public board themes are available to Pro owners.');
      return;
    }
    const selected = value === 'default' ? null : value;
    if (selected && !PRO_APPEARANCE.styles.some((style) => style.id === selected)) {
      toast.error('Choose a valid public board profile.');
      return;
    }
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session?.access_token) {
        throw new Error('Your session has expired. Sign in again.');
      }
      const response = await fetch('/api/anonlink/settings', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ publicBoardAppearance: selected }),
        cache: 'no-store',
      });
      const result = await response.json().catch(() => null) as { error?: unknown } | null;
      if (!response.ok) {
        throw new Error(typeof result?.error === 'string' ? result.error : 'Could not save the public board appearance.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the public board appearance.');
      return;
    }
    setPublicInboxAppearance(selected || 'default');
    toast.success('Public board appearance saved.');
  };

  const handleProBackgroundUpload = async (file?: File) => {
    if (!file) return;
    if (!hasProAppearance) {
      toast.error('A custom background is a Pro interface feature.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error('Choose an image under 15 MB. It will be converted to WebP locally.');
      return;
    }

    try {
      let webp = await encodeImageAsWebP(file, { maxDimension: 1440, quality: 0.72 });
      if (webp.size > 350 * 1024) {
        webp = await encodeImageAsWebP(file, { maxDimension: 1100, quality: 0.52 });
      }
      if (webp.size > 350 * 1024) {
        throw new Error('This image is still too large after WebP compression. Choose a simpler or smaller image.');
      }
      const backgroundImageDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string'
          ? resolve(reader.result)
          : reject(new Error('The compressed image could not be read.'));
        reader.onerror = () => reject(new Error('The compressed image could not be read.'));
        reader.readAsDataURL(webp);
      });
      await persistProAppearance({ backgroundImageDataUrl });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not prepare this background image.');
    }
  };


  // Safe Auth Guard check using Supabase session to prevent redirect loops
  useEffect(() => {
    const verifyUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        await Navigo.login();
      }
    };
    void verifyUser();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushPermission(Notification.permission);
    }
    if (!user?.id) return;
    let localPreferences: Record<string, unknown> = {};
    try {
      localPreferences = JSON.parse(
        localStorage.getItem(`pw_settings_${user.id}`) || '{}',
      );
    } catch {
      localPreferences = {};
    }
    const preferences = {
      ...(user.user_metadata?.notification_preferences || {}),
      ...localPreferences,
    };
    setNotifyEmail(
      typeof preferences.email === 'boolean' ? preferences.email : true,
    );
    setNotifyAssessmentResponses(
      typeof preferences.assessmentResponses === 'boolean' ?
        preferences.assessmentResponses
      : true,
    );
    setNotifyWebPush(localPreferences.webPush === true);
    const placement =
      localPreferences.inAppPosition ?? preferences.inAppPosition;
    setInAppPosition(placement === 'bottom' ? 'bottom' : 'top');
    const savedSound = localPreferences.inAppSound ?? preferences.inAppSound;
    const savedHaptics = localPreferences.inAppHaptics ?? preferences.inAppHaptics;
    setInAppSound(typeof savedSound === 'boolean' ? savedSound : platformPreferences.feedback.soundEnabled);
    setInAppHaptics(typeof savedHaptics === 'boolean' ? savedHaptics : platformPreferences.feedback.hapticsEnabled);
  }, [user, platformPreferences.feedback.soundEnabled, platformPreferences.feedback.hapticsEnabled]);

  const handleToggleWebPush = async () => {
    if (isUpdatingPush) return;
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Notifications are not supported in this browser.');
      return;
    }

    if (Notification.permission === 'granted') {
      const nextValue = !notifyWebPush;
      setIsUpdatingPush(true);
      try {
        if (nextValue) await subscribeToWebPush();
        else await unsubscribeFromWebPush();
        setNotifyWebPush(nextValue);
        await persistNotificationPreference('webPush', nextValue);
        toast.success(
          nextValue ?
            'Push notifications enabled on this device.'
          : 'Push notifications disabled on this device.',
        );
      } catch (error) {
        toast.error(
          error instanceof Error ?
            error.message
          : 'Could not update push notifications.',
        );
      } finally {
        setIsUpdatingPush(false);
      }
      return;
    }

    const permission = await requestWebNotificationPermission();
    if (permission === 'unsupported') {
      toast.error('Notifications are not supported in this browser.');
      return;
    }
    setPushPermission(permission);
    if (permission === 'granted') {
      setIsUpdatingPush(true);
      try {
        await subscribeToWebPush();
        setNotifyWebPush(true);
        await persistNotificationPreference('webPush', true);
        toast.success('Push notifications enabled on this device.');
      } catch (error) {
        toast.error(
          error instanceof Error ?
            error.message
          : 'Could not enable push notifications.',
        );
      } finally {
        setIsUpdatingPush(false);
      }
    } else {
      setNotifyWebPush(false);
      toast.error('Notification permission not granted.');
    }
  };

  // Initialize user email and display name safely without re-triggering form state loops
  useEffect(() => {
    if (user) {
      setEmail(user.email || '');
      if (!displayName) {
        setDisplayName(
          user.user_metadata?.display_name ||
            username ||
            user.user_metadata?.username ||
            user.email?.split('@')[0] ||
            'user',
        );
      }
    }
    void HybridStorage.getCacheCounts()
      .then(setCacheCounts)
      .catch(() => {});
  }, [user, username]);

  const handleClearCache = async () => {
    const confirmed = await showConfirm(
      'Clear all local cache & temporary drafts from this device? Saved cloud items will not be affected.',
      {
        title: 'Clear Local Storage',
        confirmText: 'Clear Cache',
        type: 'warning',
      },
    );

    if (!confirmed) return;

    try {
      await HybridStorage.clearLocalCache();
      setCacheCounts({ quizzes: 0, messages: 0, documents: 0 });
      toast.success('Local device storage cleared.');
    } catch (err) {
      toast.error('Failed to clear cache.');
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (!isPremium) {
      toast.error('This feature is available for only premium users');
      return;
    }

    setIsSyncingStorage(true);
    const toastId = toast.loading(
      'Syncing offline hybrid records with database...',
    );
    try {
      await HybridStorage.syncPending();
      toast.success('All local changes synchronized with cloud storage!');
    } catch (err: any) {
      toast.error('Sync failed: ' + (err?.message || 'Network unreachable.'));
    } finally {
      toast.dismiss(toastId);
      setIsSyncingStorage(false);
    }
  };

  // Handle account deletion and clearance in both Supabase and Firebase
  const handleDeleteAccount = async () => {
    const confirmation = await showPrompt(
      'DANGER: Deleting your account will permanently wipe all your quizzes, messages, books, and cloud data. Type "DELETE" to confirm:',
      {
        title: 'Permanently Delete Account',
        placeholder: 'DELETE',
      },
    );

    if (confirmation !== 'DELETE') {
      toast.info('Account deletion cancelled.');
      return;
    }

    try {
      toast.loading('Processing account deletion...');

      // 1. Firebase Auth and Firestore cleanup
      try {
        const { auth, db } = await import('@/lib/firebase');
        const { deleteUser } = await import('firebase/auth');
        const { doc, deleteDoc, collection, getDocs, query, where } =
          await import('firebase/firestore');

        if (user?.id) {
          const q = query(
            collection(db, 'tournaments'),
            where('user_id', '==', user.id),
          );
          const querySnapshot = await getDocs(q);
          const deletePromises: Promise<void>[] = [];
          querySnapshot.forEach((docSnapshot) => {
            deletePromises.push(
              deleteDoc(doc(db, 'tournaments', docSnapshot.id)),
            );
          });
          await Promise.all(deletePromises);
        }

        if (auth.currentUser) {
          await deleteUser(auth.currentUser).catch((fErr) => {
            console.warn('[Firebase] Firebase Auth delete failed:', fErr);
          });
        }
      } catch (fbErr) {
        console.warn('[Firebase] Clearance error:', fbErr);
      }

      // 2. Supabase profile and data clearance
      if (user?.id) {
        await supabase.from('profiles').delete().eq('id', user.id);
      }

      // 3. Clear local storage
      try {
        await HybridStorage.clearLocalCache();
      } catch {}

      await supabase.auth.signOut();
      await refresh();
      toast.success(
        'Your account and associated data have been deleted across all platforms.',
      );
      router.push('/');
    } catch (err: any) {
      toast.error(
        'Failed to delete account: ' +
          (err?.message || 'Please contact support.'),
      );
    } finally {
      toast.dismiss();
    }
  };

  const handleSignOut = async () => {
    const confirmed = await showConfirm(
      'Are you sure you want to log out? Ensure all offline drafts or changes have been synchronized before signing out.',
      {
        title: 'Confirm Sign Out & Cloud Sync',
        confirmText: 'Sign Out',
        type: 'warning',
      },
    );

    if (!confirmed) return;
    try {
      await HybridStorage.syncPending();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      await refresh();
      Navigo.broadcastAuth('logged_out');
      toast.success('Logged out successfully.');
      await Navigo.to('/');
    } catch (error) {
      toast.error(
        error instanceof Error ?
          error.message
        : 'Could not safely sync before logging out. Your session is still active.',
      );
    }
  };

  const createdAtFormatted =
    user?.created_at ?
      new Date(user.created_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'Recently';

  if (!user || !username) return null;

  return (
    <div className='min-h-[calc(100vh-64px)] pb-24 pt-8 px-4 sm:px-6 max-w-5xl mx-auto relative'>
      {/* Settings Header */}
      <div className='flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 border-b border-white/5 pb-6'>
        <div>
          <div className='inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pw-primary/10 border border-pw-primary/20 text-pw-primary text-xs font-bold mb-2'>
            <Settings className='h-3.5 w-3.5' /> Control Panel
          </div>
          <h1 className='text-3xl sm:text-4xl font-extrabold font-display text-white tracking-tight'>
            Settings & <span className='gradient-text'>Account.</span>
          </h1>
          <p className='text-pw-muted text-xs sm:text-sm mt-1 max-w-xl'>
            Manage your account identity, authentication security, app
            preferences, and local hybrid storage.
          </p>
        </div>

        <Button
          onClick={handleSignOut}
          variant='outline'
          className='h-10 px-4 border-white/10 hover:bg-pw-danger/10 hover:border-pw-danger/30 text-pw-muted hover:text-pw-danger text-xs font-bold gap-2 self-start md:self-auto transition-all'>
          <LogOut className='h-3.5 w-3.5' /> Log Out
        </Button>
      </div>

      {/* Settings Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className='relative'>
        <TabsList
          className='bg-white/5 bkblur border border-white/10 px-0.5 rounded-full min-h-11 max-w-full items-center justify-start flex scrollable-row self-center sticky top-0'
          style={{ gap: 0 }}>
          <TabsTrigger
            value='account'
            className='rounded-2xl text-xs h-9 px-3 sm:px-5 font-bold data-[state=active]:bg-pw-primary data-[state=active]:text-white gap-2'>
            <User className='h-3.5 w-3.5' /> Account & Profile
          </TabsTrigger>
          <TabsTrigger
            value='security'
            className='rounded-2xl text-xs h-9 px-3 sm:px-5 font-bold data-[state=active]:bg-pw-primary data-[state=active]:text-white gap-2'>
            <Shield className='h-3.5 w-3.5' /> Security
          </TabsTrigger>
          <TabsTrigger
            value='storage'
            className='rounded-2xl text-xs h-9 px-3 sm:px-5 font-bold data-[state=active]:bg-pw-primary data-[state=active]:text-white gap-2'>
            <HardDrive className='h-3.5 w-3.5' /> Storage & Sync
          </TabsTrigger>
          <TabsTrigger
            value='preferences'
            className='rounded-2xl text-xs h-9 px-3 sm:px-5 font-bold data-[state=active]:bg-pw-primary data-[state=active]:text-white gap-2'>
            <Bell className='h-3.5 w-3.5' /> Preferences
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ACCOUNT & PROFILE */}
        <TabsContent value='account'>
          <AccountTab
            displayName={displayName}
            setDisplayName={setDisplayName}
            email={email}
            createdAtFormatted={createdAtFormatted}
            handleDeleteAccount={handleDeleteAccount}
            onNavigateSecurityTab={() => handleTabChange('security')}
          />
        </TabsContent>

        {/* TAB 2: SECURITY */}
        <TabsContent value='security'>
          <SecurityTab email={email} />
        </TabsContent>

        {/* TAB 3: STORAGE & SYNC */}
        <TabsContent
          value='storage'
          className='space-y-6'>
          <div className='grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4'>
            <Card className='p-3 sm:p-5 bg-[#0c0d1c]/70 bkblur border border-white/5 rounded-2xl space-y-2'>
              <span className='text-xs text-pw-muted font-bold uppercase'>
                Quizzes
              </span>
              <p className='text-2xl font-extrabold text-white font-mono'>
                {cacheCounts.quizzes}
              </p>
            </Card>
            <Card className='p-3 sm:p-5 bg-[#0c0d1c]/70 bkblur border border-white/10 rounded-2xl space-y-2'>
              <span className='text-xs text-pw-muted font-bold uppercase'>
                Messages
              </span>
              <p className='text-2xl font-extrabold text-white font-mono'>
                {cacheCounts.messages}
              </p>
            </Card>
            <Card className='p-3 sm:p-5 bg-[#0c0d1c]/70 bkblur border border-white/10 rounded-2xl space-y-2'>
              <span className='text-xs text-pw-muted font-bold uppercase'>
                Books
              </span>
              <p className='text-2xl font-extrabold text-white font-mono'>
                {cacheCounts.documents}
              </p>
            </Card>
          </div>

          <div className='divider my-15 sm:hidden' />

          <Card className='p-0 ring-0 bg-transparent sm:p-6 sm:bg-[#0c0d1c]/70 sm:bkblur sm:backdrop-blur-md sm:border sm:border-white/10 sm:rounded-2xl sm:shadow-xl'>
            <div>
              <h3 className='text-lg font-bold font-display text-white my-1'>
                Storage Management
              </h3>
              <p className='text-[10px] text-pw-muted'>
                Ping World uses an offline-first hybrid database architecture.
                Changes made while offline are saved to your browser and pushed
                when connected.
              </p>
            </div>

            <div className='flex items-center justify-between flex-wrap gap-4 pt-4 border-t border-white/5'>
              <div>
                <h4 className='text-sm font-bold text-white'>
                  Force Synchronize Database
                </h4>
                <p className='text-[10px] text-pw-muted'>
                  Manually push pending offline mutations to the remote
                  database.
                </p>
              </div>
              <Button
                onClick={handleSyncOfflineQueue}
                disabled={isSyncingStorage}
                variant='outline'
                className='h-9 px-4 border-white/10 hover:bg-white/5 text-xs font-bold gap-2 text-pw-primary'>
                <RefreshCw
                  className={cn(
                    'h-3.5 w-3.5',
                    isSyncingStorage && 'animate-spin',
                  )}
                />{' '}
                Synchronize Cloud
              </Button>
            </div>

            <div className='flex items-center justify-between flex-wrap gap-4 pt-4 border-t border-white/5'>
              <div>
                <h4 className='text-sm font-bold text-white'>
                  Clear Local Storage Cache
                </h4>
                <p className='text-[10px] text-pw-muted'>
                  Remove cached offline items and temporary working copies on
                  this device.
                </p>
              </div>
              <Button
                onClick={handleClearCache}
                variant='outline'
                className='h-9 px-4 border-white/10 hover:bg-pw-danger/10 hover:border-pw-danger/30 text-pw-muted hover:text-pw-danger text-xs font-bold gap-2'>
                <Trash2 className='h-3.5 w-3.5' /> Clear Local Storage
              </Button>
            </div>
          </Card>
        </TabsContent>

        {/* TAB 4: PREFERENCES */}
        <TabsContent
          value='preferences'
          className='sm:space-y-4 self-center'>
          <Card className='bg-transparent ring-0 sm:ring-1 sm:p-4 sm:bg-[#0c0d1c]/70 sm:bkblur sm:border sm:border-white/5 sm:rounded-2xl space-y-3 sm:shadow-xl max-w-2xl mb-4'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <div>
                <h3 className='text-lg font-bold font-display text-white'>Pro colour profiles</h3>
                <p className='text-xs text-pw-muted'>Choose one of eight distinct colour profiles. Each updates navigation, buttons, borders, surfaces and workspace accents.</p>
              </div>
              <span className='rounded-full border border-pw-primary/25 bg-pw-primary/10 px-2.5 py-1 text-[10px] font-bold text-pw-primary'>
                {hasProAppearance ? 'PRO ACTIVE' : 'PRO EXCLUSIVE'}
              </span>
            </div>
            <div className='flex flex-wrap items-center gap-3'>
              <RadioGroup
                ariaLabel='Pro colour profile'
                value={platformPreferences.appearance.proStyle}
                onValueChange={(value) => void persistProStyle(value as ProInterfaceStyle)}
                disabled={!hasProAppearance}
                className='grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4'
                options={PRO_APPEARANCE.styles.map((style) => ({
                  value: style.id,
                  label: style.name,
                  swatches: [style.primary, style.secondary, style.background],
                }))}
              />
              {hasProAppearance ? (
                <span className='text-xs text-pw-muted'>Applied across the web workspace, including navigation, shared controls and borders.</span>
              ) : (
                <Button type='button' onClick={() => router.push('/pricing')} className='h-10 gap-2'>
                  Explore Pro
                </Button>
              )}
            </div>
            <p className='text-[11px] leading-relaxed text-pw-muted'>
              {selectedProStyle.description}
            </p>
            <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
              <label className='space-y-1.5 text-xs text-pw-muted'>
                <span className='font-semibold text-pw-text'>Navigation arrangement</span>
                <Select
                  value={platformPreferences.appearance.navigationStyle}
                  onValueChange={(value) => {
                    if (value) void persistProAppearance({ navigationStyle: value as ProNavigationStyle });
                  }}
                  disabled={!hasProAppearance}
                >
                  <SelectTrigger aria-label='Pro navigation arrangement'>
                    <SelectValue placeholder='Navigation' />
                  </SelectTrigger>
                  <SelectContent>
                    {PRO_APPEARANCE.navigationStyles.map((style) => (
                      <SelectItem key={style.id} value={style.id}>{style.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className='space-y-1.5 text-xs text-pw-muted'>
                <span className='font-semibold text-pw-text'>Visual treatment</span>
                <Select
                  value={platformPreferences.appearance.effectStyle}
                  onValueChange={(value) => {
                    if (value) void persistProAppearance({ effectStyle: value as ProEffectStyle });
                  }}
                  disabled={!hasProAppearance}
                >
                  <SelectTrigger aria-label='Pro visual treatment'>
                    <SelectValue placeholder='Visual treatment' />
                  </SelectTrigger>
                  <SelectContent>
                    {PRO_APPEARANCE.effectStyles.map((style) => (
                      <SelectItem key={style.id} value={style.id}>{style.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3'>
              <div className='min-w-0'>
                <p className='text-xs font-semibold text-pw-text'>Workspace background</p>
                <p className='text-[10px] text-pw-muted'>Optional image, converted to WebP on this device and capped at 350 KB.</p>
              </div>
              <div className='flex items-center gap-2'>
                <FilePickerButton
                  accept='image/png,image/jpeg,image/webp'
                  onFilesSelected={(files) => void handleProBackgroundUpload(files[0])}
                  disabled={!hasProAppearance}
                  className='h-8 px-3 text-[11px] font-bold'
                >
                  Choose image
                </FilePickerButton>
                {platformPreferences.appearance.backgroundImageDataUrl && (
                  <Button
                    type='button'
                    variant='outline'
                    onClick={() => void persistProAppearance({ backgroundImageDataUrl: null })}
                    className='h-8 px-3 text-[11px]'>
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <div className='flex flex-wrap items-center gap-3 text-[10px] font-mono text-pw-muted'>
              <span className='inline-flex items-center gap-1.5'>
                <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: selectedProStyle.primary }} />
                Primary accent
              </span>
              <span className='inline-flex items-center gap-1.5'>
                <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: selectedProStyle.secondary }} />
                Secondary accent
              </span>
              <span className='rounded-full border border-white/10 px-2 py-0.5'>
                {selectedProStyle.layout} layout
              </span>
              <span className='rounded-full border border-white/10 px-2 py-0.5'>
                {selectedProStyle.density} density
              </span>
            </div>
          </Card>
          <Card className='bg-transparent ring-0 sm:ring-1 sm:p-4 sm:bg-[#0c0d1c]/70 sm:bkblur sm:border sm:border-white/5 sm:rounded-2xl space-y-3 sm:shadow-xl max-w-2xl'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <div>
                <h3 className='text-lg font-bold font-display text-white'>Public board appearance</h3>
                <p className='text-xs text-pw-muted'>Set the visitor-facing colours for your anonymous message board.</p>
              </div>
              {!hasProAppearance && (
                <Button type='button' variant='outline' onClick={() => router.push('/pricing')} className='h-8 px-3 text-[11px]'>
                  Explore Pro
                </Button>
              )}
            </div>
            <Select
              value={publicInboxAppearance}
              onValueChange={(value) => void persistPublicInboxAppearance(value)}
              disabled={!hasProAppearance}
            >
              <SelectTrigger aria-label='Public board appearance' className='w-full sm:max-w-xs'>
                <SelectValue placeholder='Choose a profile' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='default'>Default Ping World</SelectItem>
                {PRO_APPEARANCE.styles.map((style) => (
                  <SelectItem key={style.id} value={style.id}>{style.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className='text-[10px] text-pw-muted'>Only your active Pro entitlement can publish a custom board palette. Visitors' own profiles are ignored.</p>
          </Card>
          <Card className='bg-transparent ring-0 sm:ring-1 sm:p-4 sm:bg-[#0c0d1c]/70 sm:bkblur sm:border sm:border-white/5 sm:rounded-2xl space-y-2 sm:shadow-xl max-w-2xl'>
            <div>
              <h3 className='text-lg font-bold font-display text-white'>
                Notification Preferences
              </h3>
            </div>

            <div className='space-y-2'>
              <div className='flex flex-wrap items-center justify-between gap-3 p-2 px-3 rounded-2xl bg-white/3 bkblur border border-white/5'>
                <div className='flex items-center gap-3'>
                  <Smartphone className='h-4 w-4 text-pw-primary' />
                  <div>
                    <span className='text-xs font-bold text-white block'>
                      In-app notification position
                    </span>
                    <span className='text-[10px] text-pw-muted'>
                      Choose where alerts appearin the website.
                    </span>
                  </div>
                </div>
                <Select
                  value={inAppPosition}
                  onValueChange={(value) => void persistInAppPosition(value === 'bottom' ? 'bottom' : 'top')}
                >
                  <SelectTrigger aria-label='In-app notification position' className='w-28'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='top'>Top</SelectItem>
                    <SelectItem value='bottom'>Bottom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className='grid gap-2 sm:grid-cols-2 mb-5'>
                <label className='flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/3 px-3 py-3'>
                  <span>
                    <span className='block text-xs font-bold text-white'>
                      Pingwrld Alerts
                    </span>
                  </span>

                  <div className='flex flex-col justify-center'>
                    <div className='flex gap-1 items-center justify-between'>
                      <span>
                        <span className='block text-xs font-bold text-white'>
                          Sound
                        </span>
                        <span className='text-[10px] text-pw-muted'>
                          Notification chime when the alert displays.{' '}
                        </span>
                      </span>
                      <Checkbox
                        ariaLabel='Notification sound'
                        checked={inAppSound}
                        onCheckedChange={(checked) => void persistInAppEffect('inAppSound', checked)}
                      />
                    </div>

                    <div className='flex gap-1 items-center justify-between'>
                      <span>
                        <span className='block text-xs font-bold text-white'>
                          Vibration
                        </span>
                        <span className='text-[10px] text-pw-muted'>
                          Vibration where the device and browser support it.
                        </span>
                      </span>
                      <Checkbox
                        ariaLabel='Notification vibration'
                        checked={inAppHaptics}
                        onCheckedChange={(checked) => void persistInAppEffect('inAppHaptics', checked)}
                      />
                    </div>
                  </div>
                </label>
                
              </div>
              <label className='flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/3 px-3 py-3'>
                <span>
                  <span className='block text-xs font-bold text-white'>Prefer local processing</span>
                  <span className='text-[10px] text-pw-muted'>Keep supported file and media processing on this device.</span>
                </span>
                <Checkbox ariaLabel='Prefer local processing' checked={platformPreferences.privacy.preferLocalProcessing} onCheckedChange={(checked) => void persistLocalProcessingPreference(checked)} />
              </label>
              <div className='flex items-center justify-between p-2 px-3 rounded-2xl bg-white/3 bkblur border border-white/5'>
                <div className='flex items-center gap-3'>
                  <Bell className='h-4 w-4 text-pw-primary' />
                  <div>
                    <span className='text-xs font-bold text-white block'>
                      Assessment response alerts
                    </span>
                    <span className='text-[10px] text-pw-muted'>
                      Combine assessment activity; active session's use.
                    </span>
                  </div>
                </div>
                <Checkbox
                  ariaLabel='Assessment response alerts'
                  checked={notifyAssessmentResponses}
                  onCheckedChange={(value) => {
                    setNotifyAssessmentResponses(value);
                    void persistNotificationPreference('assessmentResponses', value);
                  }}
                />
              </div>
              <div className='flex items-center justify-between p-2 px-3 rounded-2xl bg-white/3 bkblur border border-white/5'>
                <div className='flex items-center gap-3'>
                  <Mail className='h-4 w-4 text-pw-primary' />
                  <div>
                    <span className='text-xs font-bold text-white block'>
                      Email Notifications
                    </span>
                    <span className='text-[10px] text-pw-muted'>
                      Allow requested email exports; account confirmation emails
                      are required
                    </span>
                  </div>
                </div>
                <Checkbox
                  ariaLabel='Email notifications'
                  checked={notifyEmail}
                  onCheckedChange={(value) => {
                    setNotifyEmail(value);
                    void persistNotificationPreference('email', value);
                  }}
                />
              </div>

              <div className='flex items-center justify-between p-2 px-3 rounded-2xl bg-white/3 bkblur border border-white/5'>
                <div className='flex items-center gap-3'>
                  <Bell className='h-4 w-4 text-pw-primary' />
                  <div>
                    <span className='text-xs font-bold text-white block'>
                      Browser Notifications
                    </span>
                    <span className='text-[10px] text-pw-muted'>
                      {pushPermission === 'granted' ?
                        'Permission granted on this device'
                      : pushPermission === 'denied' ?
                        'Blocked by the browser. Allow notifications in site settings.'
                      : 'Click to request notification permission'}
                    </span>
                  </div>
                </div>
                <Checkbox
                  ariaLabel='Browser notifications'
                  checked={notifyWebPush}
                  onCheckedChange={() => void handleToggleWebPush()}
                  disabled={isUpdatingPush}
                />
              </div>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className='flex items-center justify-center min-h-[50vh]'>
          <div className='h-8 w-8 rounded-full border-2 border-pw-primary border-t-transparent animate-spin' />
        </div>
      }>
      <SettingsContent />
    </Suspense>
  );
}
