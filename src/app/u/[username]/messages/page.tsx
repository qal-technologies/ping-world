import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import PublicBoardClient from './PublicBoardClient';

interface Props {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return {
    title: `Public Message`,
    description: `Browse anonymous messages sent to @${username}.`,
    alternates: {canonical: `/u/${username}/messages`},
    robots: {
      follow: false,
      index:false,
    }
  };
}

export default async function PublicBoardPage({ params }: Props) {
  const { username } = await params;

  const safeSlug = username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{1,40}$/.test(safeSlug)) {
    return <PublicBoardClient profile={null} username={username} />;
  }

  const columns = 'id, username, display_name, avatar_url';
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

  return <PublicBoardClient profile={profile} username={safeSlug} />;
}
