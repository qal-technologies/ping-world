'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MessageCircle,
  Clock,
  Unlock,
  Lock,
  Trash2,
  Check,
  Settings2,
  Sparkles,
  Inbox,
  CornerDownRight,
  LockIcon,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import ShareCopyButton from '@/components/shared/ShareCopyButton';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { HybridStorage } from '@/lib/storage-utils';
import { supabase } from '@/lib/supabase';
import { useAppContext } from '@/context/AppContext';
import { cn } from '@/lib/utils';
import { PREMIUM_TIERS, resolveTier } from '@/lib/config/premium';
import { PRO_APPEARANCE } from '@ping-world/config';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface MessageStorageRecord {
  id: string;
  content?: string | null;
  is_seen?: boolean;
  isSeen?: boolean;
  is_approved?: boolean;
  isApproved?: boolean;
  timestamp?: string;
  created_at?: string;
  expires_at?: string | null;
  recipient_id?: string;
  sender_tag?: string | null;
  pre_reply?: string | null;
}

interface MessageRow {
  id: string;
  content: string;
  isSeen: boolean;
  isApproved: boolean;
  timestamp: string;
  expires_at?: string | null;
  recipient_id?: string;
  pre_reply?: string;
}

const messageApiRequest = async (
  endpoint: string,
  init: RequestInit = {},
): Promise<Record<string, unknown>> => {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError || !session?.access_token) {
    throw new Error('Your session has expired. Sign in again.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(endpoint, {
    ...init,
    headers,
    cache: 'no-store',
  });
  const result = await response.json().catch(() => null) as
    | Record<string, unknown>
    | null;
  if (!response.ok) {
    throw new Error(
      typeof result?.error === 'string'
        ? result.error
        : 'The message request could not be completed.',
    );
  }
  return result ?? {};
};

export default function MessageLandingPage() {
  const { premiumTier, user, isFeatureUnlocked, username } = useAppContext();

  const isPremium = isFeatureUnlocked('anonlink');
  const [activeTab, setActiveTab] = useState<'inbox' | 'settings'>('inbox');

  const [linkId, setLinkId] = useState('');
  const [expiryDays, setExpiryDays] = useState<number>(1);
  const [isPublicInbox, setIsPublicInbox] = useState(false);
  const [publicBoardAppearance, setPublicBoardAppearance] = useState('default');
  const [blockedWords, setBlockedWords] = useState<string[]>([]);
  const [newBlockedWord, setNewBlockedWord] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // const [selectedReplies, setSelectedReplies] = useState<string[]>([
  //   '💜 I felt this deeply',
  //   '😭 Why did you wait this long?',
  //   '😂 I needed to hear this',
  //   '🤐 This stays between us',
  //   '🫣 I always knew...',
  //   "👀 Say more. I'm listening.",
  // ]);

  const [messageTitle, setMessageTitle] = useState('');
  const [messages, setMessages] = useState<MessageRow[]>([]);

  const configuredInboxTier = resolveTier(premiumTier);
  const inboxTier =
    configuredInboxTier === 'free' && isPremium ? 'flexible' : configuredInboxTier;
  const maxActiveMessages = PREMIUM_TIERS[inboxTier].maxMessages;
  const activeMessageUsage = Number.isFinite(maxActiveMessages)
    ? Math.min(100, (messages.length / Math.max(1, maxActiveMessages)) * 100)
    : 0;

  const [loading, setLoading] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // Load username & messages
  useEffect(() => {
    let cancelled = false;
    const fetchUserAndMessages = async () => {
      setLoading(true);
      try {
        let userId = '';
        if (user) {
          userId = user.id;

          const metadata = user.user_metadata || {};
          setLinkId(
            typeof metadata.custom_link_id === 'string'
              ? metadata.custom_link_id
              : '',
          );
          setIsPublicInbox(metadata.is_public_inbox === true);
          setPublicBoardAppearance(
            typeof metadata.public_inbox_appearance === 'string'
              ? metadata.public_inbox_appearance
              : 'default',
          );
          setBlockedWords(
            Array.isArray(metadata.blocked_words)
              ? metadata.blocked_words.filter((word: unknown): word is string => typeof word === 'string').slice(0, 40)
              : [],
          );
          setMessageTitle(
            typeof metadata.custom_question === 'string'
              ? metadata.custom_question.slice(0, 160)
              : '',
          );
          const configuredExpiry = Number(metadata.message_expiry_days);
          if (Number.isFinite(configuredExpiry) && configuredExpiry > 0) {
            const configuredTier = resolveTier(premiumTier);
            const expiryTier = configuredTier === 'free' && isPremium ? 'flexible' : configuredTier;
            const maxDays = PREMIUM_TIERS[expiryTier].maxExpiryDays;
            setExpiryDays(Math.max(1, Math.min(maxDays, Math.round(configuredExpiry))));
          }
        }

        if (!userId) {
          if (!cancelled) setMessages([]);
          return;
        }

        const formatMsgs = (list: MessageStorageRecord[] | null | undefined): MessageRow[] =>
          (list ?? [])
            .filter((message) => {
              if (!message.expires_at) return true;
              const expiry = Date.parse(message.expires_at);
              return Number.isFinite(expiry) && expiry > Date.now();
            })
            .map((m) => ({
              id: m.id,
              content: m.content || '',
              isSeen: typeof m.is_seen === 'boolean' ? m.is_seen : m.isSeen === true,
              isApproved: typeof m.is_approved === 'boolean' ? m.is_approved : m.isApproved === true,
              timestamp: m.created_at || m.timestamp || new Date().toISOString(),
              expires_at: m.expires_at,
              pre_reply: m.sender_tag || m.pre_reply || undefined,
            }));

        try {
          const result = await messageApiRequest('/api/anonymous-messages');
          if (!cancelled) setMessages(formatMsgs(result.messages as MessageStorageRecord[]));
        } catch {
          // Keep the local-first inbox available when the API or network is down.
          const initial = await HybridStorage.getAll('message', (fresh) => {
            if (!cancelled) setMessages(formatMsgs(fresh));
          });
          if (!cancelled) setMessages(formatMsgs(initial));
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchUserAndMessages();
    return () => { cancelled = true; };
  }, [user?.id, user?.user_metadata?.custom_link_id, user?.user_metadata?.is_public_inbox, user?.user_metadata?.public_inbox_appearance, user?.user_metadata?.custom_question, user?.user_metadata?.message_expiry_days, premiumTier, isPremium]);


  const addBlockedWord = () => {
    const word = newBlockedWord.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    if (!word) return;
    if (word.length > 48) {
      toast.error('Each filter can be up to 48 characters.');
      return;
    }
    if (blockedWords.includes(word)) {
      setNewBlockedWord('');
      return;
    }
    if (blockedWords.length >= 40) {
      toast.error('You can add up to 40 custom filters.');
      return;
    }
    setBlockedWords((current) => [...current, word]);
    setNewBlockedWord('');
  };

  const saveInboxSettings = async () => {
    if (!username) {
      toast.error('You must be logged in to configure your inbox.');
      return;
    }

    setSavingSettings(true);
    try {
      if (!user) throw new Error('Not authenticated');

      if (isPublicInbox && !isPremium) {
        throw new Error('A paid AnonLink entitlement is required to publish a message board.');
      }
      const configuredTier = resolveTier(premiumTier);
      const expiryTier = configuredTier === 'free' && isPremium ? 'flexible' : configuredTier;
      const maxDays = PREMIUM_TIERS[expiryTier].maxExpiryDays;
      const safeExpiryDays = Math.max(1, Math.min(maxDays, Math.round(Number(expiryDays) || 1)));
      const safeQuestion = messageTitle.trim().slice(0, 160);
      const safeLinkId = linkId.trim().toLowerCase();
      if (safeLinkId && !/^[a-z0-9_-]{3,40}$/.test(safeLinkId)) {
        throw new Error('Custom link IDs must be 3–40 characters using lowercase letters, numbers, hyphens or underscores.');
      }

      const savedSettings = await messageApiRequest('/api/anonlink/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          customQuestion: safeQuestion,
          messageExpiryDays: safeExpiryDays,
          isPublicInbox,
          customLinkId: safeLinkId,
          blockedWords,
          publicBoardAppearance: publicBoardAppearance === 'default' ? null : publicBoardAppearance,
        }),
      });
      if (Array.isArray(savedSettings.blockedWords)) {
        setBlockedWords(savedSettings.blockedWords.filter(
          (word): word is string => typeof word === 'string',
        ));
      }

      setExpiryDays(safeExpiryDays);
      setMessageTitle(safeQuestion);
      setLinkId(safeLinkId);
      setPublicBoardAppearance(
        typeof savedSettings.publicBoardAppearance === 'string'
          ? savedSettings.publicBoardAppearance
          : 'default',
      );
      toast.success('Inbox configurations saved successfully.');
    } catch (err: any) {
      console.error('Failed to save settings:', err);
      toast.error('Failed to save configurations: ' + (err.message || err));
    } finally {
      setSavingSettings(false);
    }
  };

  const markAsRead = async (id: string) => {
    if (!user?.id) {
      toast.error('Sign in to update this message.');
      return;
    }
    try {
      await messageApiRequest(
        `/api/anonymous-messages/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify({ action: 'seen' }) },
      );
      await HybridStorage.updateLocal(id, 'message', { isSeen: true, is_seen: true });
      setMessages((current) =>
        current.map((message) => message.id === id ? { ...message, isSeen: true } : message),
      );
    } catch {
      toast.error('Could not update this message. Check your connection and try again.');
    }
  };

  const deleteMessage = async (id: string) => {
    if (!user?.id) {
      toast.error('Sign in to delete this message.');
      return;
    }
    try {
      await messageApiRequest(
        `/api/anonymous-messages/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      await HybridStorage.removeLocal(id, 'message');
      setMessages((current) => current.filter((message) => message.id !== id));
      toast.success('Anonymous message deleted.');
    } catch {
      toast.error('Could not delete this message. Check your connection and try again.');
    }
  };

  const toggleMessageApproval = async (id: string, approved: boolean) => {
    if (!user?.id) {
      toast.error('Sign in to manage public board visibility.');
      return;
    }
    if (!isPremium) {
      toast.error('Public board moderation requires an unlocked AnonLink plan.');
      return;
    }

    try {
      await messageApiRequest(
        `/api/anonymous-messages/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action: 'approval', approved }),
        },
      );

      await HybridStorage.updateLocal(id, 'message', {
        is_approved: approved,
        isApproved: approved,
      });
      setMessages((current) =>
        current.map((message) =>
          message.id === id
            ? { ...message, isApproved: approved }
            : message,
        ),
      );
      toast.success(
        approved
          ? 'Message approved for your public board.'
          : 'Message hidden from your public board.',
      );
    } catch {
      toast.error('Could not update public board visibility. Please try again.');
    }
  };

  const handleStaticTogglePremium = () => {
    if (!isPremium) {
      toast.info(
        '⭐ Premium Upgrade Required: Public boards require a paid subscription (Flexible, Standard, or Pro).',
      );
      return;
    }

    setIsPublicInbox((prev) => !prev);
  };

  return (
    <div className='relative overflow-hidden min-h-[calc(100vh-64px)] pb-20'>
      {/* Background decoration */}
      <div className='orb orb-primary w-[500px] h-[500px] -top-40 -right-40 opacity-20' />
      <div className='orb orb-secondary w-[400px] h-[400px] bottom-0 -left-20 opacity-15' />

      <div className='container relative mx-auto px-6 sm:px-8 pt-12 max-w-7xl'>
        {/* Header Section */}
        <div className='flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 flex-wrap'>
          <div>
            <div className='badge border-pw-primary/20 bg-pw-primary/10 text-pw-primary mb-3'>
              <MessageCircle className='h-3.5 w-3.5' />
              Engagement
            </div>
            <h1 className='text-3xl sm:text-4xl font-extrabold font-display leading-[1.1]'>
              Private <span className='gradient-text'>messaging.</span>
            </h1>
            <p className='mt-2 text-sm text-pw-muted'>
              Configure and receive anonymous messages, with expiry timeframe,
              customize link id, custom questions and monitor incoming anonymous
              messages in real-time.
            </p>
          </div>

          <div
            className='flex bg-white/5 rounded-2xl border border-white/5 bkblur-sm'
            style={{ maxWidth: 'max-content', minWidth: 'max-content' }}>
            <button
              onClick={() => setActiveTab('inbox')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-2xl transition-all ${activeTab === 'inbox' ? 'bg-pw-primary text-white' : 'text-pw-muted hover:text-pw-text'}`}>
              <Inbox className='h-5 w-5' /> Message Board
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-2xl transition-all ${activeTab === 'settings' ? 'bg-pw-primary text-white' : 'text-pw-muted hover:text-pw-text'}`}>
              <Settings2 className='h-5 w-5' /> Link Config
            </button>
          </div>
        </div>

        <div className='divider mb-8' />

        {/* Tab Content */}
        <AnimatePresence mode='wait'>
          {activeTab === 'inbox' ?
            <motion.div
              key='inbox-tab'
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className='grid grid-cols-1 lg:grid-cols-12 gap-8'>
              {/* Message Cards */}
              <div className='lg:col-span-8 space-y-6'>
                {loading ?
                  <div className='space-y-4'>
                    {[1, 2, 3].map((n) => (
                      <Card
                        key={n}
                        className='p-6 bg-pw-surface/40 border-white/5 animate-pulse relative overflow-hidden'>
                        <div className='flex items-center justify-between gap-4 border-b border-white/5 pb-3 mb-4'>
                          <div className='h-4 bg-white/5 rounded w-1/4' />
                          <div className='h-4 bg-white/5 rounded w-1/6' />
                        </div>
                        <div className='h-6 bg-white/5 rounded w-3/4 mb-3' />
                        <div className='h-4 bg-white/5 rounded w-1/2' />
                      </Card>
                    ))}
                  </div>
                : messages.length === 0 ?
                  <Card className='card-glow p-10 text-center flex flex-col items-center justify-center min-h-[300px]'>
                    <div className='w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-6'>
                      <Inbox className='h-8 w-8 text-pw-muted animate-pulse' />
                    </div>
                    <h3 className='text-lg font-bold'>Your inbox is empty</h3>
                    <p className='text-xs text-pw-muted mt-2 max-w-sm'>
                      Share your secure anonymous link with your audience to
                      start receiving submissions.
                    </p>
                    <Button
                      onClick={() => setActiveTab('settings')}
                      className='btn-primary mt-6 text-xs h-10 px-6 font-bold'>
                      Set Up Links
                    </Button>
                  </Card>
                : <div className='space-y-4'>
                    {messages.map((msg) => (
                      <Card
                        key={msg.id}
                        className='p-2 bg-pw-surface/40 hover:bg-pw-surface/75 border-white/5 transition-all relative overflow-hidden group bkblur'>
                        {/* Meta Row */}
                        <div className='flex items-center justify-between gap-4 text-[10px] text-pw-muted font-mono mb-4 border-b border-white/5 pb-3'>
                          <div className='flex flex-wrap items-center gap-3'>
                            <span className='font-bold text-pw-primary border border-pw-primary/20 bg-pw-primary/10 rounded px-2 py-1'>
                              Anonymous
                            </span>
                            <span className='flex items-center gap-1'>
                              <Clock className='h-3 w-3' />{' '}
                              {new Date(msg.timestamp).toLocaleString()}
                            </span>
                            {msg.expires_at && (
                              <span className='hidden sm:inline-flex items-center gap-1 text-pw-warning'>
                                Expires:{' '}
                                {new Date(msg.expires_at).toLocaleDateString()}
                              </span>
                            )}
                            {!msg.isSeen && (
                              <span className='inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-white bg-pw-secondary/80 font-bold'>
                                NEW
                              </span>
                            )}
                            {msg.isApproved && (
                              <span className='inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-pw-success bg-pw-success/10 font-bold'>
                                <Eye className='h-3 w-3' />
                                APPROVED
                              </span>
                            )}
                          </div>

                          <div className='flex items-center gap-2'>
                            {isPremium && (
                              <button
                                onClick={() => toggleMessageApproval(msg.id, !msg.isApproved)}
                                className='text-pw-primary hover:text-pw-primary/80 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1 flex items-center gap-1'
                                title={msg.isApproved ? 'Remove approval from public board' : 'Approve for public board'}
                                aria-label={msg.isApproved ? 'Remove public board approval' : 'Approve message for public board'}
                              >
                                {msg.isApproved ? <EyeOff className='h-4 w-4' /> : <Eye className='h-4 w-4' />}
                                <span className='font-bold uppercase text-[9px] hidden sm:inline'>
                                  {msg.isApproved ? 'Unapprove' : 'Approve'}
                                </span>
                              </button>
                            )}
                            {!msg.isSeen && (
                              <button
                                onClick={() => markAsRead(msg.id)}
                                className='text-pw-success hover:text-pw-success/80 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1 flex items-center gap-1'
                                title='Mark as read'>
                                <Check className='h-3 w-3' />
                                <span className='font-bold uppercase text-[9px]'>
                                  Mark Read
                                </span>
                              </button>
                            )}
                            <button
                              onClick={() => deleteMessage(msg.id)}
                              className='text-pw-danger hover:text-pw-danger/80 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1'
                              title='Delete secret message'>
                              <Trash2 className='h-4 w-4' />
                            </button>
                          </div>
                        </div>

                        {/* Content text */}
                        <p className='text-white text-base leading-relaxed break-words font-medium pr-6'>
                          &quot;{msg.content}&quot;
                        </p>

                        {/* Pre-reply tags if available */}
                        {msg.pre_reply && (
                          <div className='mt-4 flex items-center gap-2 text-xs text-pw-success font-bold font-mono'>
                            <CornerDownRight className='h-3 w-3 text-pw-success' />
                            <span>Quick Replied: {msg.pre_reply}</span>
                          </div>
                        )}
                      </Card>
                    ))}
                  </div>
                }
              </div>

              {/* Sidebar stats/links preview */}
              <div className='lg:col-span-4 flex flex-col gap-6'>
                <Card className='bg-transparent ring-0 sm:ring-1 sm:p-4 space-y-2 sm:bkblur'>
                  <h4 className='text-xs font-bold uppercase tracking-widest text-pw-muted flex items-center gap-2'>
                    <Sparkles className='h-4 w-4 text-pw-primary' /> Active
                    Statistics
                  </h4>
                  <div className='grid grid-cols-2 gap-4 pt-2'>
                    <div className='p-4 bg-white/5 border border-white/5 rounded-xl'>
                      <span className='text-2xl font-bold font-mono'>
                        {messages.length}
                      </span>
                      <p className='text-[10px] text-pw-muted uppercase font-bold mt-1'>
                        Received
                      </p>
                    </div>
                    <div className='p-4 bg-white/5 border border-white/5 rounded-xl'>
                      <span className='text-2xl font-bold font-mono'>
                        {messages.filter((m) => !m.isSeen).length}
                      </span>
                      <p className='text-[10px] text-pw-muted uppercase font-bold mt-1'>
                        Unread
                      </p>
                    </div>
                  </div>
                  <div className='space-y-2 px-1 pt-1'>
                    <div className='flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-wide text-pw-muted'>
                      <span>Active inbox capacity</span>
                      <span className='font-mono text-pw-text'>
                        {messages.length} / {Number.isFinite(maxActiveMessages) ? maxActiveMessages : 'Unlimited'}
                      </span>
                    </div>
                    {Number.isFinite(maxActiveMessages) && (
                      <div
                        className='h-1.5 overflow-hidden rounded-full bg-white/10'
                        role='progressbar'
                        aria-label='Active inbox capacity'
                        aria-valuemin={0}
                        aria-valuemax={maxActiveMessages}
                        aria-valuenow={Math.min(messages.length, maxActiveMessages)}
                      >
                        <div
                          className='h-full rounded-full bg-pw-primary transition-[width]'
                          style={{ width: `${activeMessageUsage}%` }}
                        />
                      </div>
                    )}
                    <p className='text-[10px] text-pw-muted'>
                      Expired or deleted messages free up capacity.
                    </p>
                  </div>
                </Card>

                <Card className='bg-transparent ring-0 sm:ring-1 sm:p-4 space-y-2 sm:bkblur'>
                  <h4 className='text-xs font-bold uppercase tracking-widest text-pw-muted'>
                    Interactive Links
                  </h4>
                  <div className='space-y-3'>
                    <div className='p-1.5 px-2 bg-white/5 border border-white/5 rounded-xl flex items-center justify-between'>
                      <div className='truncate'>
                        <span className='text-[10px] block font-bold text-pw-muted uppercase'>
                          Send Message Link
                        </span>
                        <span className='text-xs font-medium text-pw-primary truncate'>
                          /u/{linkId || username}
                        </span>
                      </div>
                      <ShareCopyButton
                        value={origin ? `${origin}/u/${encodeURIComponent(linkId.trim() || username || '')}` : ''}
                        label='Share inbox link'
                        iconOnly
                        showQrCode
                        className='h-8 w-8 border-transparent bg-transparent p-1 text-pw-muted hover:bg-white/6 hover:text-pw-primary'
                      />
                    </div>

                    {isPremium && (
                      <div className='p-1.5 px-2 bg-white/5 border border-white/5 rounded-xl flex items-center justify-between'>
                        <div className='truncate'>
                          <span className='text-[10px] block font-bold text-pw-muted uppercase flex items-center gap-1.5'>
                            Public Board Link
                            {!isPremium && (
                              <span className='text-[8px] bg-amber-500/20 text-amber-500 font-bold border border-amber-500/20 rounded px-1 scale-90'>
                                PRO
                              </span>
                            )}
                          </span>
                          <span
                            className={cn(
                              'text-xs font-medium text-pw-secondary truncate',
                              !isPremium && 'slection-none opacity-90',
                            )}>
                            /u/{linkId || username}/messages
                          </span>
                        </div>
                        <ShareCopyButton
                          value={origin ? `${origin}/u/${encodeURIComponent(linkId.trim() || username || '')}/messages` : ''}
                          label='Share public board link'
                          iconOnly
                          showQrCode
                          className='h-8 w-8 border-transparent bg-transparent p-1 text-pw-muted hover:bg-white/6 hover:text-pw-secondary'
                        />
                      </div>
                    )}
                  </div>
                </Card>
              </div>
            </motion.div>
          : <motion.div
              key='settings-tab'
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className='grid grid-cols-1 lg:grid-cols-12 gap-8'>
              {/* Main settings options */}
              <div className='lg:col-span-8 space-y-6'>
                <Card className='bg-transparent ring-0 sm:ring-1 sm:glass p-1 sm:p-8 space-y-6'>
                  <div>
                    <h3 className='text-lg font-bold mb-1'>
                      Message Lifespan & Expiry
                    </h3>
                    <p className='text-xs text-pw-muted'>
                      Messages automatically disappear from the database after
                      this period.
                    </p>
                  </div>

                  <div className='grid grid-cols-2 md:grid-cols-3 sm:grid-cols-5 gap-3'>
                    {[
                      {
                        l: '24 Hours',
                        v: 1,
                        minTier: ['free', 'flexible', 'standard', 'pro'],
                      },
                      {
                        l: '3 Days',
                        v: 3,
                        minTier: ['flexible', 'standard', 'pro'],
                      },
                      { l: '7 Days', v: 7, minTier: ['standard', 'pro'] },
                      { l: '30 Days', v: 30, minTier: ['pro'] },
                    ].map((item) => {
                      const isLocked = !item.minTier.includes(premiumTier);
                      return (
                        <button
                          key={item.v}
                          onClick={() => {
                            if (isLocked) {
                              toast.info(
                                '⭐ Extended message lifespan (> 2 days) is restricted to flexible/premium subscribers.',
                              );
                              return;
                            }
                            setExpiryDays(item.v);
                            toast.success(
                              `Expiry length selection updated to ${item.l}!`,
                            );
                          }}
                          className={`h-11 px-3 text-xs font-bold rounded-lg border transition-all flex items-center justify-between bkblur ${
                            expiryDays === item.v ?
                              'bg-pw-primary/10 border-pw-primary text-pw-primary'
                            : 'border-white/10 hover:bg-white/5 text-pw-muted'
                          } ${isLocked ? 'opacity-50 cursor-not-allowed' : ''}`}>
                          <span>{item.l}</span>
                          {isLocked && (
                            <span className='text-[8px] bg-amber-500/20 text-amber-500 font-bold border border-amber-500/20 rounded px-1 ml-1 flex items-center gap-1'>
                              <LockIcon size={14} />
                              <span>PRO</span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </Card>

                {/* Pre-reply customization */}
                <Card className='bg-card/20 ring-0 sm:ring-1 sm:bg-card/70 sm:bkblur sm:p-6 sm:p-8 space-y-6 mt-10 sm:mt-0'>
                  <div>
                    <h3 className='text-lg font-bold mb-1'>
                      Inbox Personalization Configurations
                    </h3>
                    <p className='text-xs text-pw-muted'>
                      Customize your anonymous inbox fields, custom questions,
                      and customized URL structures.
                    </p>
                  </div>

                  <div className='flex flex-col gap-1'>
                    <label
                      className='min-w-full font-bold text-pw-text'
                      htmlFor='link-id'>
                      Add Link Id <span className='text-xs'>(optional)</span>
                    </label>
                    <div className='flex gap-2'>
                      <Input
                        id='link-id'
                        value={linkId}
                        onChange={(e) =>
                          setLinkId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40))
                        }
                        placeholder='link-id'
                        className='bg-white/5 border-white/10 h-10 text-xs'
                      />
                    </div>
                    <span className='text-[10px] text-pw-muted'>
                      3–40 characters: lowercase letters, numbers, hyphens or underscores. Must be unique.
                    </span>
                  </div>

                  <div className='flex flex-col gap-1'>
                    <label
                      className='min-w-full font-bold text-pw-text'
                      htmlFor='message-title'>
                      Add custom Question{' '}
                      <span className='text-xs'>(optional)</span>
                    </label>
                    <div className='flex gap-2'>
                      <Input
                        id='message-title'
                        value={messageTitle}
                        onChange={(e) => setMessageTitle(e.target.value)}
                        placeholder='Say something...'
                        className='bg-white/5 border-white/10 h-10 text-xs'
                        onKeyDown={(e) =>
                          e.key === 'Enter' && saveInboxSettings()
                        }
                      />
                    </div>
                  </div>

                  <div className='mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-3 space-y-3'>
                    <div>
                      <h4 className='text-xs font-bold text-pw-text'>Custom word filters</h4>
                      <p className='mt-1 text-[10px] leading-relaxed text-pw-muted'>
                        Matching messages are quietly filtered before they reach your inbox. Words are private to you and are not shown to senders.
                      </p>
                    </div>
                    <div className='flex gap-2'>
                      <Input
                        value={newBlockedWord}
                        onChange={(event) => setNewBlockedWord(event.target.value)}
                        onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), addBlockedWord())}
                        maxLength={48}
                        placeholder='Add a word or phrase'
                        aria-label='Custom message filter'
                        className='h-9 text-xs bg-white/5 border-white/10'
                      />
                      <Button type='button' variant='outline' onClick={addBlockedWord} className='h-9 px-3 text-xs'>
                        Add
                      </Button>
                    </div>
                    {blockedWords.length > 0 && (
                      <div className='flex flex-wrap gap-2'>
                        {blockedWords.map((word) => (
                          <span key={word} className='inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-pw-text'>
                            {word}
                            <button
                              type='button'
                              aria-label={`Remove filter ${word}`}
                              onClick={() => setBlockedWords((current) => current.filter((item) => item !== word))}
                              className='rounded-full p-0.5 text-pw-muted hover:text-pw-danger'>
                              <X className='h-3 w-3' />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <p className='text-[10px] text-pw-muted'>{blockedWords.length} / 40 filters</p>
                  </div>

                  <div className='pt-4 flex justify-end'>
                    <Button
                      onClick={saveInboxSettings}
                      disabled={savingSettings}
                      className='btn-primary h-9 px-6 text-xs font-bold gap-2'>
                      {savingSettings ?
                        <>
                          <span className='h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin' />
                          Creating...
                        </>
                      : 'Create Link'}
                    </Button>
                  </div>
                </Card>
              </div>

              {/* Sidebar premium control */}
              <div className='lg:col-span-4 flex flex-col gap-6'>
                <Card className='card-glow p-4 space-y-2'>
                  <div className='flex justify-between items-start'>
                    <div>
                      <h4 className='text-sm font-bold uppercase tracking-wider'>
                        Public Board
                      </h4>
                      <p className='text-[11px] text-pw-muted mt-1'>
                        Allows anyone to view a page of all messages sent to
                        you.
                      </p>
                    </div>
                    {!isPremium && (
                      <span className='text-[8px] bg-amber-500/20 text-amber-500 font-bold border border-amber-500/20 rounded px-1.5 py-0.5 flex gap-1 items-center'>
                        <Lock className='h-4 w-4' /> PRO
                      </span>
                    )}
                  </div>

                  <div className='pt-2 border-t border-white/5 flex items-center justify-between'>
                    <span className='text-xs font-bold text-pw-muted flex items-center gap-1.5 font-mono'>
                      {isPublicInbox ?
                        <Unlock className='h-4 w-4 text-amber-500' />
                      : <Lock className='h-4 w-4' />}
                      {isPublicInbox ?
                        'PUBLIC READ ALLOWED'
                      : 'LOCKED (PRIVATE)'}
                    </span>
                    <button
                      disabled={!isPremium}
                      onClick={handleStaticTogglePremium}
                      className={`w-12 h-6 px-1 rounded-full flex items-center transition-all ${isPublicInbox ? 'bg-amber-500 justify-end' : 'bg-white/10 justify-start'}`}>
                      <span className='w-4 h-4 rounded-full bg-white shadow-xl' />
                    </button>
                  </div>
                  <p className='mt-2 text-[10px] leading-relaxed text-pw-muted'>
                    Only messages you approve individually appear on the public board. Turning the board off hides approved messages without deleting them.
                  </p>
                  {resolveTier(premiumTier) === 'pro' && (
                    <div className='pt-3 mt-3 border-t border-white/5 space-y-2'>
                      <label className='text-xs font-semibold text-pw-text' htmlFor='public-board-appearance'>
                        Visitor appearance
                      </label>
                      <Select value={publicBoardAppearance} onValueChange={setPublicBoardAppearance}>
                        <SelectTrigger id='public-board-appearance' aria-label='Public board visitor appearance' className='text-xs'>
                          <SelectValue placeholder='Choose a colour profile' />
                        </SelectTrigger>
                        <SelectContent searchable searchPlaceholder='Find a colour profile…'>
                          <SelectItem value='default'>Default Ping World</SelectItem>
                          {PRO_APPEARANCE.styles.map((style) => (
                            <SelectItem key={style.id} value={style.id}>{style.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className='text-[10px] leading-relaxed text-pw-muted'>This palette is selected by you and applies to public visitors, regardless of their own plan.</p>
                    </div>
                  )}
                </Card>
              </div>
            </motion.div>
          }
        </AnimatePresence>
      </div>
    </div>
  );
}
