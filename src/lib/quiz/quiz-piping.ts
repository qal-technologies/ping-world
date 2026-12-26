/**
 * Compatibility entry point for existing quiz UI imports.
 * Piping and condition evaluation live in @ping-world/core; this file keeps
 * only the app-specific media envelope helpers.
 */
export {
  calculateDobAgeDays,
  calculateDobAgeYears,
  evaluateQuizCondition,
  formatDobAge,
  formatDobToWords,
  getDobGetter,
  resolveEvalExpressions,
  resolvePipedText,
  resolveStandardTokens,
  detectPingKeys,
} from '@ping-world/core';
export type { PipingContext } from '@ping-world/core';

export const PW_MEDIA_PREFIX = 'pw_media_enc_v1::';
export const PW_MEDIA_SUFFIX = '::pw_tag_end';

/**
 * Wraps a data URL with a Base64-encoded metadata header and Ping World marker. This is tagging, not encryption or access control.
 */
export function packPingWorldMediaUrl(
  rawUrl: string,
  meta?: { name?: string; size?: number; type?: string },
): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  // If already packed, return as is
  if(rawUrl.startsWith(PW_MEDIA_PREFIX) && rawUrl.endsWith(PW_MEDIA_SUFFIX)) return rawUrl;

  const header = {
    t: Date.now(),
    n: meta?.name || 'attachment',
    s: meta?.size || 0,
    m: meta?.type || 'application/octet-stream',
  };

  const encodedHeader = btoa(JSON.stringify(header));
  return `${PW_MEDIA_PREFIX}${encodedHeader}::${rawUrl}${PW_MEDIA_SUFFIX}`;
}

/**
 * Unpacks the metadata header and data URL. The marker does not provide confidentiality or tamper protection.
 */
export function unpackPingWorldMediaUrl(taggedUrl: string | null | undefined): {
  url: string;
  name?: string;
  size?: number;
  type?: string;
  isPingWorldTagged: boolean;
} {
  if (!taggedUrl || typeof taggedUrl !== 'string') {
    return { url: '', isPingWorldTagged: false };
  }

  if (taggedUrl.startsWith(PW_MEDIA_PREFIX) && taggedUrl.endsWith(PW_MEDIA_SUFFIX)) {
    try {
      const stripped = taggedUrl
        .slice(PW_MEDIA_PREFIX.length, -PW_MEDIA_SUFFIX.length);
      const firstCol = stripped.indexOf('::');
      if (firstCol !== -1) {
        const headerB64 = stripped.substring(0, firstCol);
        const dataUrl = stripped.substring(firstCol + 2);
        const meta = JSON.parse(atob(headerB64));
        return {
          url: dataUrl,
          name: meta.n,
          size: meta.s,
          type: meta.m,
          isPingWorldTagged: true,
        };
      }
    } catch {
      // Fallback if parsing fails
    }
  }

  return {
    url: taggedUrl,
    isPingWorldTagged: false,
  };
}

