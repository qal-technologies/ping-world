import type { NavigationTarget, QueryParams, RouteParams } from "./types.js";

const DANGEROUS_PROTOCOL = /^(?:javascript|vbscript|data|file|blob):/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Resolves a navigation target to a same-origin URL string.
 * Rejects credentials, protocol-relative URLs, dangerous schemes and malformed paths.
 */
export function resolveSafeUrl(target: NavigationTarget, origin: string, fallback = "/"): string | null {
  if (typeof origin !== "string" || !origin.trim()) return null;
  let base: URL;
  try { base = new URL(origin); } catch { return null; }
  const raw = target instanceof URL ? target.href : target;
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || CONTROL_CHARS.test(value) || DANGEROUS_PROTOCOL.test(value) || value.startsWith("//") || value.startsWith("\\\\")) return null;
  if (value.includes("\\\\")) return null;
  try {
    const resolved = new URL(value, base.origin + (base.pathname.endsWith("/") ? base.pathname : base.pathname + "/"));
    if (resolved.origin !== base.origin || resolved.username || resolved.password) return null;
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    const path = resolved.pathname || "/";
    if (!path.startsWith("/")) return null;
    return path + resolved.search + resolved.hash;
  } catch {
    return null;
  }
}

/**
 * Adds query parameters without corrupting fragments or existing query strings.
 * Existing keys are preserved; new scalar values replace keys and arrays append.
 */
export function appendQueryParams(path: string, params: QueryParams): string {
  const url = new URL(path, "https://navigo.invalid");
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, String(item));
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  return url.pathname + url.search + url.hash;
}

/** Serializes query parameters using URLSearchParams semantics. */
export function buildQueryString(params: QueryParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach(item => query.append(key, String(item)));
    else query.set(key, String(value));
  }
  const result = query.toString();
  return result ? `?${result}` : "";
}

/**
 * Matches exact, named-segment (:id), single-segment (*) and catch-all (**)
 * patterns. Malformed percent-encoding never throws; it simply fails to match.
 */
export function matchRoutePattern(pattern: string, pathname: string): { matches: boolean; params: RouteParams } {
  const empty = { matches: false, params: {} as RouteParams };
  if (!pattern || !pathname || CONTROL_CHARS.test(pattern) || CONTROL_CHARS.test(pathname)) return empty;
  const clean = (value: string) => {
    const withoutQuery = value.split(/[?#]/, 1)[0] || "/";
    const normalized = "/" + withoutQuery.split("/").filter(Boolean).join("/");
    return normalized.length > 1 ? normalized.replace(/\/$/, "") : "/";
  };
  const patternPath = clean(pattern);
  const actualPath = clean(pathname);
  const expected = patternPath.split("/").filter(Boolean);
  const actual = actualPath.split("/").filter(Boolean);
  const params: Record<string, string> = {};
  let i = 0;
  for (; i < expected.length; i++) {
    const token = expected[i]!;
    if (token === "**") return { matches: true, params };
    if (i >= actual.length) return empty;
    const segment = actual[i]!;
    if (token === "*") continue;
    if (token.startsWith(":")) {
      const key = token.slice(1);
      if (!key || Object.hasOwn(params, key)) return empty;
      try { params[key] = decodeURIComponent(segment); } catch { return empty; }
    } else if (token !== segment) return empty;
  }
  return i === actual.length ? { matches: true, params } : empty;
}
