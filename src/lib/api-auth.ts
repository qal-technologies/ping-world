import { createClient } from '@supabase/supabase-js';
import { extractBearerToken } from '@ping-world/core';

const getSupabaseAuthConfig = () => ({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  key:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY,
});

/** Validate a Supabase access token. Never trust a caller-supplied user id. */
export async function getRequestUserFromToken(
  token: string | undefined,
  maxTokenLength = 16 * 1024,
) {
  const { url, key } = getSupabaseAuthConfig();
  if (!token || token.length > maxTokenLength || !url || !key) return null;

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
  const token = extractBearerToken(authorization) || undefined;
  return getRequestUserFromToken(token);
}

/** Read request text incrementally and enforce a real byte limit before buffering. */
export async function readTextWithinLimit(request: Request, maxBytes: number): Promise<string> {
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  if (!request.body) return '';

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
    return raw;
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') throw error;
    throw new Error('INVALID_BODY');
  } finally {
    try { reader.releaseLock(); } catch {
      // The stream may already have released its reader after cancellation.
    }
  }
}

/** Read JSON without buffering an unbounded request body into memory. */
export async function readJsonWithinLimit(request: Request, maxBytes: number) {
  const raw = await readTextWithinLimit(request, maxBytes);
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error('INVALID_JSON');
  }
}

/** Read a bounded JSON object and reject arrays, primitives and null. */
export async function readJsonObjectWithinLimit(
  request: Request,
  maxBytes: number,
): Promise<Record<string, unknown>> {
  const value: unknown = await readJsonWithinLimit(request, maxBytes);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("INVALID_BODY");
  }
  return value as Record<string, unknown>;
}
