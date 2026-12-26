import type { BotClassification, BotDetectionResult } from "./server-types.js";

export interface NavigoServerOptions {
  /** Exact paths or segment-aware path prefixes excluded from indexing. */
  readonly noIndexPaths?: readonly string[];
  /** Apply conservative security headers. HSTS is deliberately opt-in. */
  readonly securityHeaders?: boolean;
  /** Explicit HSTS value; only set after confirming all relevant hosts use HTTPS. */
  readonly strictTransportSecurity?: string;
  /** Optional server-owned authorization policy for protected paths. */
  readonly authorize?: (request: Request) => boolean | Response | Promise<boolean | Response>;
  /** Optional explicit status for denied requests. */
  readonly deniedStatus?: 403 | 404;
  /** Optional user-agent patterns to observe; never blocks by default. */
  readonly blockedUserAgentPatterns?: readonly RegExp[];
}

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
 * Classifies user-agent claims for analytics and policy hints only.
 * User-agent strings are spoofable and are never treated as verified identity.
 */
export function classifyUserAgent(userAgent: string | null | undefined): BotDetectionResult {
  const ua = typeof userAgent === "string" ? userAgent.trim() : "";
  if (!ua) return {
    isBot: false, classification: "unknown_bot", shouldIndex: false, shouldFollow: false,
    isAiAgent: false, anomalyScore: 0, reasons: ["User-Agent is absent; no bot conclusion is made."],
  };
  for (const [name, pattern] of SEARCH_BOTS) if (pattern.test(ua)) return result("search_engine", name, false);
  for (const [name, pattern] of AI_BOTS) if (pattern.test(ua)) return result("ai_crawler", name, true);
  for (const [name, pattern] of SOCIAL_BOTS) if (pattern.test(ua)) return result("social_crawler", name, false);
  return { isBot: false, classification: "human", shouldIndex: true, shouldFollow: true, isAiAgent: false, anomalyScore: 0, reasons: [] };
}

function result(classification: BotClassification, botName: string, ai: boolean): BotDetectionResult {
  return {
    isBot: true, classification, botName, shouldIndex: true, shouldFollow: true,
    isAiAgent: ai, anomalyScore: 0, reasons: [`User-Agent claims to be ${botName}; identity is not verified.`],
  };
}

function pathMatches(pathname: string, configured: string): boolean {
  const prefix = configured.trim();
  if (!prefix.startsWith("/")) return false;
  if (pathname === prefix) return true;
  return prefix.endsWith("/") ? pathname.startsWith(prefix) : pathname.startsWith(prefix + "/");
}

/**
 * Returns headers that a host adapter should merge into its outgoing response.
 * Navigo does not manufacture an empty 204 response in place of the host page.
 */
export function getWebSecurityHeaders(request: Request, options: NavigoServerOptions = {}): Headers {
  const url = new URL(request.url);
  const headers = new Headers();
  if (options.noIndexPaths?.some(path => pathMatches(url.pathname, path))) {
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    headers.set("Cache-Control", "private, no-store, max-age=0");
  }
  if (options.securityHeaders !== false) {
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("X-Frame-Options", "SAMEORIGIN");
    if (options.strictTransportSecurity && url.protocol === "https:") {
      headers.set("Strict-Transport-Security", options.strictTransportSecurity);
    }
  }
  return headers;
}

/**
 * Creates a standard Web Fetch authorization gate. Returns null to continue
 * the host framework's pipeline, or a Response to terminate it. Security
 * headers are exposed separately through getWebSecurityHeaders().
 */
export function createWebSecurityHandler(options: NavigoServerOptions = {}) {
  return async (request: Request): Promise<Response | null> => {
    if (options.blockedUserAgentPatterns?.some(pattern => {
      pattern.lastIndex = 0;
      return pattern.test(request.headers.get("user-agent") ?? "");
    })) {
      return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    if (!options.authorize) return null;
    let decision: boolean | Response;
    try { decision = await options.authorize(request); }
    catch { return new Response("Forbidden", { status: options.deniedStatus ?? 403, headers: { "Cache-Control": "no-store" } }); }
    if (decision instanceof Response) return decision;
    if (!decision) return new Response("Not Found", { status: options.deniedStatus ?? 404, headers: { "Cache-Control": "no-store" } });
    return null;
  };
}
