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
    description: `Send an anonymous message to @${username}. They won't know who you are.`,
    alternates: {canonical: `/u/${username}`},
    robots: {
      follow: false,
      index:false,
    }
  };
}

export default async function PublicInboxPage({ params }: Props) {
  const { username } = await params;

  // Use only columns that exist in the deployed profiles table.
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, tier')
    .eq('username', username)
    .maybeSingle();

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
