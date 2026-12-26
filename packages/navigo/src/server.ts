import type { BotClassification, BotDetectionResult } from "./server-types.js";

export interface NavigoServerOptions {
  /** Exact paths or segment-aware path prefixes excluded from indexing. */
  readonly noIndexPaths?: readonly string[];
  /** Apply conservative security headers. HSTS is deliberately opt-in. */
  readonly securityHeaders?: boolean;
  /** Explicit HSTS value; set only after confirming all relevant hosts use HTTPS. */
  readonly strictTransportSecurity?: string;
  /** Paths to which the optional authorize callback applies. Omit to apply it to every request. */
  readonly authorizePaths?: readonly string[];
  /** Server-owned authorization policy. Never replace the host's session/authentication system. */
  readonly authorize?: (request: Request, signal: AbortSignal) => boolean | Response | Promise<boolean | Response>;
  /** Status used when authorization denies a request. */
  readonly deniedStatus?: 403 | 404;
  /** Maximum time for the authorization callback; defaults to 5 seconds. */
  readonly authorizationTimeoutMs?: number;
  /** Optional explicit user-agent patterns to block. No bot is blocked by default. */
  readonly blockedUserAgentPatterns?: readonly RegExp[];
}

const hasControlCharacters = (value: string) =>
  Array.from(value).some(character => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });

const SEARCH_BOTS: ReadonlyArray<[string, RegExp]> = [
  ["Googlebot", /googlebot|google-inspectiontool/i],
  ["Bingbot", /bingbot|msnbot/i],
  ["DuckDuckBot", /duckduckbot/i],
  ["Applebot", /applebot/i],
  ["Baiduspider", /baiduspider/i],
  ["YandexBot", /yandexbot/i],
];
const AI_BOTS: ReadonlyArray<[string, RegExp]> = [
  ["GPTBot", /gptbot|oai-searchbot|chatgpt-user/i],
  ["PerplexityBot", /perplexitybot/i],
  ["ClaudeBot", /claudebot|claude-web|anthropic-ai/i],
  ["Google-Extended", /google-extended/i],
];
const SOCIAL_BOTS: ReadonlyArray<[string, RegExp]> = [
  ["Twitterbot", /twitterbot/i],
  ["FacebookExternalHit", /facebookexternalhit|facebot/i],
  ["LinkedInBot", /linkedinbot/i],
  ["Slackbot", /slackbot/i],
  ["Discordbot", /discordbot/i],
];

/**
 * Classifies User-Agent claims for analytics and policy hints only.
 * User-Agent strings are spoofable and never establish verified identity.
 */
export function classifyUserAgent(userAgent: string | null | undefined): BotDetectionResult {
  const ua = typeof userAgent === "string" ? userAgent.trim() : "";
  if (!ua) {
    return {
      isBot: false, classification: "unknown_bot", shouldIndex: true, shouldFollow: true,
      isAiAgent: false, anomalyScore: 0, reasons: ["User-Agent is absent; no bot conclusion is made."],
    };
  }
  for (const [name, pattern] of SEARCH_BOTS) if (pattern.test(ua)) return botResult("search_engine", name, false);
  for (const [name, pattern] of AI_BOTS) if (pattern.test(ua)) return botResult("ai_crawler", name, true);
  for (const [name, pattern] of SOCIAL_BOTS) if (pattern.test(ua)) return botResult("social_crawler", name, false);
  return {
    isBot: false, classification: "human", shouldIndex: true, shouldFollow: true,
    isAiAgent: false, anomalyScore: 0, reasons: [],
  };
}

function botResult(classification: BotClassification, botName: string, ai: boolean): BotDetectionResult {
  return {
    isBot: true, classification, botName, shouldIndex: true, shouldFollow: true,
    isAiAgent: ai, anomalyScore: 0,
    reasons: [`User-Agent claims to be ${botName}; identity is not verified.`],
  };
}

/** Matches a configured path on segment boundaries, avoiding /adminish matches for /admin. */
function normalizePolicyPath(value: string): string | null {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[?#]/.test(value) ||
    value.includes(String.fromCharCode(92)) ||
    hasControlCharacters(value)
  ) return null;

  const segments: string[] = [];
  for (const rawSegment of value.split("/")) {
    if (!rawSegment) continue;
    let segment: string;
    try { segment = decodeURIComponent(rawSegment); } catch { return null; }
    if (
      segment === "." ||
      segment === ".." ||
      segment.includes("/") ||
      segment.includes(String.fromCharCode(92)) ||
      hasControlCharacters(segment) ||
      /(?:%25)+(?:2f|5c|2e|0[0-9a-f]|1[0-9a-f]|7f)/i.test(segment) ||
      /%(?:2f|5c|2e|0[0-9a-f]|1[0-9a-f]|7f)/i.test(segment)
    ) return null;
    segments.push(segment);
  }
  return segments.length ? "/" + segments.join("/") : "/";
}

/** Matches encoded or plain paths on segment boundaries; malformed paths fail closed. */
export function isPathWithinPrefix(pathname: string, configured: string): boolean {
  if (typeof pathname !== "string" || typeof configured !== "string") return false;
  const path = normalizePolicyPath(pathname);
  const prefix = normalizePolicyPath(configured);
  if (!path || !prefix) return false;
  return prefix === "/" ? true : path === prefix || path.startsWith(prefix + "/");
}

/** Returns headers that a host adapter should merge into its outgoing response. */
export function getWebSecurityHeaders(request: Request, options: NavigoServerOptions = {}): Headers {
  const url = new URL(request.url);
  const headers = new Headers();
  const isNoIndex = options.noIndexPaths?.some(path => isPathWithinPrefix(url.pathname, path)) ?? false;
  const isAuthorizedPath = Boolean(options.authorize) &&
    (options.authorizePaths === undefined || options.authorizePaths.some(path => isPathWithinPrefix(url.pathname, path)));

  if (isNoIndex) headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (isNoIndex || isAuthorizedPath) {
    headers.set("Cache-Control", "private, no-store, max-age=0");
  }

  if (options.securityHeaders !== false) {
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("X-Frame-Options", "SAMEORIGIN");
    headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    if (options.strictTransportSecurity && url.protocol === "https:") {
      const hsts = options.strictTransportSecurity.trim();
      const match = /^max-age=(\d+)(;\s*includeSubDomains)?(;\s*preload)?$/i.exec(hsts);
      if (match) {
        const maxAge = Number(match[1]);
        const includesSubdomains = Boolean(match[2]);
        const requestsPreload = Boolean(match[3]);
        if (Number.isSafeInteger(maxAge) && maxAge <= 63072000 &&
            (!requestsPreload || (includesSubdomains && maxAge >= 31536000))) {
          headers.set("Strict-Transport-Security", hsts);
        }
      }
    }
  }
  return headers;
}

/** Merges Navigo response headers while preserving the host response body and status. */
export function applyWebSecurityHeaders(response: Response, request: Request, options: NavigoServerOptions = {}): Response {
  const headers = new Headers(response.headers);
  const policyHeaders = getWebSecurityHeaders(request, options);
  for (const [key, value] of policyHeaders) {
    if (key.toLowerCase() === "cache-control" || !headers.has(key)) headers.set(key, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * Creates a standard Web Fetch authorization gate. Returns null to continue
 * the host framework pipeline, or a Response to terminate it. This is not a
 * replacement for authorization in the application’s own data/API handlers.
 */
export function createWebSecurityHandler(options: NavigoServerOptions = {}) {
  if (
    options.authorizePaths !== undefined &&
    (!Array.isArray(options.authorizePaths) ||
      options.authorizePaths.some(path => normalizePolicyPath(path) === null))
  ) {
    throw new TypeError("Navigo authorizePaths must contain only safe absolute path prefixes.");
  }
  if (
    options.noIndexPaths !== undefined &&
    (!Array.isArray(options.noIndexPaths) ||
      options.noIndexPaths.some(path => normalizePolicyPath(path) === null))
  ) {
    throw new TypeError("Navigo noIndexPaths must contain only safe absolute path prefixes.");
  }
  if (options.authorize !== undefined && typeof options.authorize !== "function") {
    throw new TypeError("Navigo authorize must be a function.");
  }
  if (
    options.blockedUserAgentPatterns !== undefined &&
    (!Array.isArray(options.blockedUserAgentPatterns) ||
      options.blockedUserAgentPatterns.some(pattern => !(pattern instanceof RegExp)))
  ) {
    throw new TypeError("Navigo blockedUserAgentPatterns must contain regular expressions.");
  }

  return async (request: Request): Promise<Response | null> => {
    const userAgent = request.headers.get("user-agent") ?? "";
    if (options.blockedUserAgentPatterns?.some(pattern => {
      pattern.lastIndex = 0;
      return pattern.test(userAgent);
    })) {
      return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
    }

    if (!options.authorize) return null;
    if (options.authorizePaths !== undefined &&
        !options.authorizePaths.some(path => isPathWithinPrefix(new URL(request.url).pathname, path))) {
      return null;
    }

    const configuredTimeout = options.authorizationTimeoutMs ?? 5_000;
    const timeoutMs = Number.isSafeInteger(configuredTimeout)
      ? Math.max(100, Math.min(configuredTimeout, 30_000))
      : 5_000;
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let decision: boolean | Response;
    try {
      decision = await Promise.race([
        Promise.resolve(options.authorize(request, controller.signal)),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => {
            controller.abort("Authorization timed out.");
            reject(new Error("authorization-timeout"));
          }, timeoutMs);
        }),
      ]);
    } catch {
      return new Response("Authorization could not be evaluated.", {
        status: 503,
        headers: { "Cache-Control": "no-store", "Retry-After": "5" },
      });
    } finally {
      if (timeout) clearTimeout(timeout);
    }
    if (decision instanceof Response) {
      const headers = new Headers(decision.headers);
      headers.set("Cache-Control", "private, no-store, max-age=0");
      return new Response(decision.body, {
        status: decision.status,
        statusText: decision.statusText,
        headers,
      });
    }
    if (!decision) {
      return new Response(options.deniedStatus === 404 ? "Not Found" : "Forbidden", {
        status: options.deniedStatus ?? 403,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return null;
  };
}

/**
 * Wraps a Web Fetch application handler with Navigo's optional request policy
 * and response headers. Authentication must be supplied by the host app.
 */
export function withNavigoServer(
  handler: (request: Request) => Response | Promise<Response>,
  options: NavigoServerOptions = {},
): (request: Request) => Promise<Response> {
  if (typeof handler !== "function") throw new TypeError("A Fetch handler is required.");
  const gate = createWebSecurityHandler(options);
  return async request => {
    const denied = await gate(request);
    if (denied) return applyWebSecurityHeaders(denied, request, options);
    const response = await handler(request);
    return applyWebSecurityHeaders(response, request, options);
  };
}
