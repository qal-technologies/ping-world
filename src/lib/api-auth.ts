import { createClient } from '@supabase/supabase-js';

const getSupabaseAuthConfig = () => ({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  // Token validation needs only the public key. Never use a service-role key
  // for ordinary request authentication.
  key:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
});

/** Validate a Supabase access token. Never trust a caller-supplied user id. */
export async function getRequestUserFromToken(token: string | undefined) {
  const { url, key } = getSupabaseAuthConfig();
  if (!token || token.length > 16 * 1024 || !url || !key) return null;

  try {
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10_000) }),
      },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('[getRequestUserFromToken] auth.getUser failed:', error.message);
      }
      return null;
    }
    return data.user;
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[getRequestUserFromToken] Exception during auth validation:', err);
    }
    return null;
  }
}

/** Validate a bearer session with Supabase Auth; never trust a caller-supplied user id. */
export async function getRequestUser(request: Request) {
  const authorization = request.headers.get('authorization');
  const token = authorization?.match(/^Bearer\\s+(.+)$/i)?.[1];
  return getRequestUserFromToken(token);
}

/** Read JSON without buffering an unbounded request body into memory. */
export async function readJsonWithinLimit(request: Request, maxBytes: number) {
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  if (!request.body) return {};

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let raw = '';
  let bytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error('PAYLOAD_TOO_LARGE');
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') throw error;
    throw new Error('INVALID_JSON');
  } finally {
    try { reader.releaseLock(); } catch {
      // The stream may already have released its reader after cancellation.
    }
  }

  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error('INVALID_JSON');
  }
}
