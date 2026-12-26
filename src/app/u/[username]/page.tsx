import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import PublicInboxForm from './PublicInboxForm';

interface Props {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return {
    title: `Message ${username}`,
    description: `Send a message to @${username} without sharing your account identity with the recipient.`,
    alternates: {canonical: `/u/${username}`},
    robots: {
      follow: false,
      index:false,
    }
  };
}

export default async function PublicInboxPage({ params }: Props) {
  const { username } = await params;

  const safeSlug = username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{1,40}$/.test(safeSlug)) {
    return <PublicInboxForm profile={null} username={username} />;
  }

  const columns = 'id, username, display_name, avatar_url, tier, custom_link_id';
  const { data: usernameProfile } = await supabase
    .from('profiles')
    .select(columns)
    .eq('username', safeSlug)
    .maybeSingle();
  const { data: customLinkProfile } = usernameProfile
    ? { data: null }
    : await supabase
        .from('profiles')
        .select(columns)
        .eq('custom_link_id', safeSlug)
        .maybeSingle();
  const profile = usernameProfile || customLinkProfile;

  let customQuestion = '';
  if (profile?.id) {
    try {
      const admin = getSupabaseAdmin();
      const { data } = await admin.auth.admin.getUserById(profile.id);
      const value = data.user?.user_metadata?.custom_question;
      if (typeof value === 'string') customQuestion = value.slice(0, 160);
    } catch {
      // The inbox remains usable with its default prompt if metadata is unavailable.
    }
  }

  return (
    <PublicInboxForm
      profile={profile ? { ...profile, custom_question: customQuestion } : null}
      username={username}
    />
  );
}
