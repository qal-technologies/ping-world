/**
 * Extract a single bearer credential from an HTTP Authorization header.
 * Rejects malformed schemes, empty values and whitespace inside the token.
 */
export function extractBearerToken(authorization: string | null | undefined): string | null {
  if (!authorization) return null;
  const match = authorization.match(/^\s*Bearer\s+([A-Za-z0-9._~+/-]+=*)\s*$/i);
  return match?.[1] ?? null;
}
