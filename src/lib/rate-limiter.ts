import { isIP } from 'node:net';
import { NextRequest } from 'next/server';

interface RateLimitInfo {
  count: number;
  resetTime: number;
}

// This is a bounded, per-process fallback. Production deployments still need
// a shared atomic store to enforce limits across serverless instances.
const rateLimitStore = new Map<string, RateLimitInfo>();
const MAX_RATE_LIMIT_ENTRIES = 10_000;
let operationsSinceCleanup = 0;

function pruneExpired(now: number): void {
  for (const [key, info] of rateLimitStore) {
    if (now >= info.resetTime) rateLimitStore.delete(key);
  }

  if (rateLimitStore.size > MAX_RATE_LIMIT_ENTRIES) {
    const oldest = [...rateLimitStore.entries()]
      .sort((a, b) => a[1].resetTime - b[1].resetTime)
      .slice(0, rateLimitStore.size - MAX_RATE_LIMIT_ENTRIES);
    for (const [key] of oldest) rateLimitStore.delete(key);
  }
}

/**
 * Extract a validated address from proxy-provided request headers.
 * Prefer the single-address proxy header; when using a forwarded chain, use
 * its right-most valid address rather than a caller-controlled first entry.
 */
export function getClientIp(req: NextRequest): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp && isIP(realIp)) return realIp;

  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const candidates = forwardedFor.split(',').map((value) => value.trim()).filter((value) => isIP(value));
    const trustedEdgeCandidate = candidates.at(-1);
    if (trustedEdgeCandidate) return trustedEdgeCandidate;
  }

  return 'unknown';
}

/**
 * Best-effort per-process limiter. It bounds memory and avoids a background
 * interval, but must be backed by shared storage for production-wide limits.
 */
export function isRateLimited(
  ip: string,
  route: string,
  limit: number,
  windowMs: number,
): { limited: boolean; remaining: number; reset: number } {
  const isLocalDev =
    process.env.NODE_ENV !== 'production' &&
    (ip === '127.0.0.1' ||
      ip === '::1' ||
      ip === 'localhost' ||
      ip === '::ffff:127.0.0.1' ||
      ip.startsWith('192.168.') ||
      ip.startsWith('10.'));

  const effectiveLimit = isLocalDev ? Math.max(limit * 50, 1000) : limit;
  const now = Date.now();
  if (++operationsSinceCleanup >= 128) {
    operationsSinceCleanup = 0;
    pruneExpired(now);
  }

  const key = `${ip}:${route}`;
  const info = rateLimitStore.get(key);

  if (!info || now >= info.resetTime) {
    const resetTime = now + windowMs;
    if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES && !rateLimitStore.has(key)) {
      pruneExpired(now);
      if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
        const oldest = rateLimitStore.keys().next().value;
        if (oldest) rateLimitStore.delete(oldest);
      }
    }
    rateLimitStore.set(key, { count: 1, resetTime });
    return { limited: false, remaining: effectiveLimit - 1, reset: resetTime };
  }

  if (info.count >= effectiveLimit) {
    return { limited: !isLocalDev, remaining: 0, reset: info.resetTime };
  }

  info.count += 1;
  return { limited: false, remaining: effectiveLimit - info.count, reset: info.resetTime };
}
