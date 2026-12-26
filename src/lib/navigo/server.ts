/**
 * Navigo Server - Multi-Platform Route Security, Bot Intelligence & SEO Suite
 *
 * Universal Server Engine compatible with:
 * - Next.js Edge & Node.js Middleware (`NextRequest`, `NextResponse`)
 * - Universal Web Fetch Standards (`Request`, `Response` - Cloudflare Workers, Deno, Bun, Fastly, Astro, Remix)
 * - Express & Connect Middleware (`(req, res, next) => void` - Express, NestJS, Koa)
 *
 * Capabilities:
 * - Advisory User-Agent classification (never used as verified identity)
 * - Bounded WebCrypto passkey comparison (not a substitute for application authentication)
 * - Stealth Ghost Mode (Indistinguishable 404 decoy preventing resource enumeration)
 * - Enterprise Security Headers (COOP, HSTS, XFO, Nosniff, Referrer-Policy)
 * - Dynamic Discovery File Generation (`/robots.txt`, `/llms.txt`, `/.well-known/a-catalog.json`)
 *
 * @packageDocumentation
 */

import { NextRequest, NextResponse } from 'next/server';
import { isPathWithinPrefix } from '@ping-world/navigo/server';
import { resolveSafeUrl } from '@ping-world/navigo/url';
import type {
  BotClassification,
  BotDetectionResult,
  NavigoBreadcrumb,
  NavigoDiscoveryOptions,
  NavigoMiddlewareConfig,
  ServerLockOptions,
} from './types';

// User-Agent claims for search engine crawlers (not identity verification)
const SEARCH_ENGINE_BOTS: Record<string, RegExp> = {
  Googlebot: /googlebot|google-inspectiontool|adsbot-google|mediapartners-google/i,
  Bingbot: /bingbot|msnbot|bingpreview/i,
  DuckDuckBot: /duckduckbot|duckduckgo-favicons-bot/i,
  Baiduspider: /baiduspider/i,
  YandexBot: /yandexbot|yandeximages|yandexmetrika/i,
  Applebot: /applebot(?!\-extended)/i,
  Qwantify: /qwantify/i,
  Sogou: /sogou/i,
};

// Generative AI and AI search crawlers
const AI_CRAWLERS: Record<string, RegExp> = {
  ChatGPT: /chatgpt\-user|gptbot|oai\-searchbot/i,
  PerplexityBot: /perplexitybot/i,
  ClaudeBot: /claudebot|claude\-web|anthropic\-ai/i,
  GoogleExtended: /google\-extended/i,
  ApplebotExtended: /applebot\-extended/i,
  MetaAi: /meta\-externalagent/i,
  Diffbot: /diffbot/i,
  Bytespider: /bytespider/i,
  CCBot: /ccbot/i,
  Cohere: /cohere\-ai/i,
};

// Social preview unfurlers
const SOCIAL_CRAWLERS: Record<string, RegExp> = {
  Twitterbot: /twitterbot/i,
  FacebookExternalHit: /facebookexternalhit|facebot/i,
  LinkedInBot: /linkedinbot/i,
  Slackbot: /slackbot|slack\-imgproxy/i,
  WhatsApp: /whatsapp/i,
  TelegramBot: /telegrambot/i,
  Discordbot: /discordbot/i,
  Pinterest: /pinterest/i,
};

// Aggressive unauthorized scrapers, vulnerability scanners & automated audit bots
const MALICIOUS_SCRAPERS: Record<string, RegExp> = {
  Sqlmap: /sqlmap/i,
  Nikto: /nikto/i,
  Nmap: /nmap/i,
  Masscan: /masscan/i,
  Zgrab: /zgrab/i,
  Gobuster: /gobuster/i,
  DirBuster: /dirbuster/i,
  WPScan: /wpscan/i,
  Acunetix: /acunetix/i,
  Nessus: /nessus/i,
  Qualys: /qualys/i,
  OpenVAS: /openvas/i,
  Nuclei: /nuclei/i,
  BurpSuite: /burpcollaborator|burpsuite/i,
  Ffuf: /ffuf/i,
  Feroxbuster: /feroxbuster/i,
  Havij: /havij/i,
};

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
}

function safeSiteOrigin(value?: string): string {
  try {
    const url = new URL(value || 'https://example.com');
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) {
      return url.origin;
    }
  } catch { /* use a safe documentation fallback */ }
  return 'https://example.com';
}

function cleanDiscoveryText(value: unknown, fallback: string, maxLength = 1200): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, maxLength) : fallback;
}

function safeDiscoveryPath(value: unknown, origin: string): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') ||
      /[?#\u0000-\u001f\u007f]/.test(value) || value.includes('\\')) return null;
  const safe = resolveSafeUrl(value, origin);
  if (!safe || safe.includes('?') || safe.includes('#')) return null;
  return new URL(safe, origin).pathname;
}

function safeDiscoveryUrl(value: unknown, origin: string): string | null {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value, origin);
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

function safePublicTools(options: NavigoDiscoveryOptions, origin: string) {
  if (!Array.isArray(options.publicTools)) return [];
  return options.publicTools.slice(0, 100).flatMap((tool) => {
    if (!tool || typeof tool !== 'object') return [];
    const route = safeDiscoveryPath(tool.route, origin);
    if (!route) return [];
    return [{
      id: cleanDiscoveryText(tool.id, 'tool', 128),
      name: cleanDiscoveryText(tool.name, 'Tool', 128).replace(/[\[\]]/g, ''),
      route: route.replace(/[()]/g, character => encodeURIComponent(character)),
      description: cleanDiscoveryText(tool.description, '', 500).replace(/[\\[\\]()_*#>|]/g, ''),

      ...(Array.isArray(tool.inputFormats) ? { inputFormats: tool.inputFormats.slice(0, 20).map(v => cleanDiscoveryText(v, '', 64)).filter(Boolean) } : {}),
      ...(Array.isArray(tool.outputFormats) ? { outputFormats: tool.outputFormats.slice(0, 20).map(v => cleanDiscoveryText(v, '', 64)).filter(Boolean) } : {}),
    }];
  });
}

export class NavigoServer {
  /**
   * Performs a fixed-width digest comparison for bounded passkeys.
   * WebCrypto is used so this does not depend on Node-only APIs in Edge runtimes.
   * JavaScript cannot promise strict constant-time execution; use a mature
   * server authentication system for high-value authorization.
   */
  public static async timingSafeCompare(a: string, b: string): Promise<boolean> {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return false;
    const encoder = new TextEncoder();
    const left = encoder.encode(a);
    const right = encoder.encode(b);
    const maxBytes = 1024;
    if (left.length > maxBytes || right.length > maxBytes) return false;

    const fixedWidth = (bytes: Uint8Array) => {
      const buffer = new Uint8Array(maxBytes + 2);
      buffer[0] = (bytes.length >>> 8) & 0xff;
      buffer[1] = bytes.length & 0xff;
      buffer.set(bytes, 2);
      return buffer;
    };

    try {
      const [leftDigest, rightDigest] = await Promise.all([
        subtle.digest('SHA-256', fixedWidth(left)),
        subtle.digest('SHA-256', fixedWidth(right)),
      ]);
      const leftHash = new Uint8Array(leftDigest);
      const rightHash = new Uint8Array(rightDigest);
      let difference = 0;
      for (let index = 0; index < leftHash.length; index++) {
        difference |= leftHash[index] ^ rightHash[index];
      }
      return difference === 0;
    } catch {
      return false;
    }
  }

  /**
   * Evaluates and classifies a User-Agent string with anti-bypass heuristic checks.
   *
   * Detects:
   * 1. Empty/missing/whitespace User-Agent (flagged as anomalous scraper).
   * 2. Known security vulnerability tools and automated scanners.
   * 3. AI search crawlers.
   * 4. Certified search engines.
   * 5. Social preview bots.
   *
   * @param userAgent - Client User-Agent header value
   * @param headers - Optional full request headers map for discrepancy scoring
   * @returns Detailed intelligence report
   */
  public static detectBot(
    userAgent: string | null | undefined,
    headers?: Headers | Record<string, string | string[] | undefined>
  ): BotDetectionResult {
    const reasons: string[] = [];
    let anomalyScore = 0;

    // Missing User-Agent values are common in integrations and tests; they do not prove abuse.
    if (!userAgent || typeof userAgent !== 'string' || !userAgent.trim() || userAgent.trim() === '-') {
      return {
        isBot: false,
        classification: 'unknown_bot',
        shouldIndex: true,
        shouldFollow: true,
        isAiAgent: false,
        anomalyScore: 0,
        reasons: ['User-Agent is absent; no bot or authorization conclusion is made.'],
      };
    }

    const ua = userAgent.trim();

    // 2. Check Unauthorized Scrapers and Vulnerability Scanners
    for (const [name, regex] of Object.entries(MALICIOUS_SCRAPERS)) {
      if (regex.test(ua)) {
        return {
          isBot: true,
          classification: 'unauthorized_scraper',
          botName: name,
          shouldIndex: false,
          shouldFollow: false,
          isAiAgent: false,
          anomalyScore: 90,
          reasons: [`Matches known scanner/scraper signature: ${name}`],
        };
      }
    }

    // 3. Check AI Crawlers (SearchGPT, Perplexity, Claude, etc.)
    for (const [name, regex] of Object.entries(AI_CRAWLERS)) {
      if (regex.test(ua)) {
        return {
          isBot: true,
          classification: 'ai_crawler',
          botName: name,
          shouldIndex: true,
          shouldFollow: true,
          isAiAgent: true,
          anomalyScore: 10,
          reasons: [`Identified AI Agent: ${name}`],
        };
      }
    }

    // 4. Check Certified Search Engines
    for (const [name, regex] of Object.entries(SEARCH_ENGINE_BOTS)) {
      if (regex.test(ua)) {
        return {
          isBot: true,
          classification: 'search_engine',
          botName: name,
          shouldIndex: true,
          shouldFollow: true,
          isAiAgent: false,
          anomalyScore: 0,
          reasons: [`Certified search engine crawler: ${name}`],
        };
      }
    }

    // 5. Check Social Link Previewers
    for (const [name, regex] of Object.entries(SOCIAL_CRAWLERS)) {
      if (regex.test(ua)) {
        return {
          isBot: true,
          classification: 'social_crawler',
          botName: name,
          shouldIndex: true,
          shouldFollow: true,
          isAiAgent: false,
          anomalyScore: 5,
          reasons: [`Social metadata unfurler: ${name}`],
        };
      }
    }

    if (headers) {
      const getHeader = (name: string): string | null => {
        if ('get' in headers && typeof headers.get === 'function') return headers.get(name);
        const values = headers as Record<string, string | string[] | undefined>;
        const value = values[name] ?? values[name.toLowerCase()];
        return Array.isArray(value) ? value[0] ?? null : value ?? null;
      };
      const acceptLanguage = getHeader('accept-language');
      const accept = getHeader('accept');
      const claimsDesktopBrowser = /mozilla\/5\.0/i.test(ua) && !/mobile/i.test(ua);
      if (claimsDesktopBrowser && !acceptLanguage) {
        anomalyScore += 20;
        reasons.push('Browser-like User-Agent without Accept-Language; weak analytics signal only.');
      }
      if (claimsDesktopBrowser && accept === '*/*') {
        anomalyScore += 20;
        reasons.push('Browser-like User-Agent with generic Accept header; weak analytics signal only.');
      }
    }

    return {
      isBot: false,
      classification: 'human',
      shouldIndex: true,
      shouldFollow: true,
      isAiAgent: false,
      anomalyScore,
      reasons,
    };
  }

  /**
   * Applies an explicit security lockdown to a route.
   *
   * Supports:
   * - Constant-time timing-safe passkey verification.
   * - Key rotation support via passKey arrays.
   * - Custom passkey verification callbacks.
   * - Stealth 404 ghost mode.
   *
   * @param request - Next.js Request object
   * @param options - Lockdown configuration options
   */
  public static async evaluateRouteLock(
    request: NextRequest,
    options: ServerLockOptions = {}
  ): Promise<{ locked: boolean; response?: NextResponse }> {
    const headerKey = options.keyHeaderName || 'x-navigo-key';
    // Secrets in URLs leak through browser history, referrers, logs and analytics.
    const providedKey = request.headers.get(headerKey) || '';

    // 1. Custom passkey verification callback
    if (options.verifyPasskey) {
      try {
        const verified = await options.verifyPasskey(providedKey, request);
        if (verified) return { locked: false };
      } catch (e) {
        console.error('[NavigoServer] Error in verifyPasskey:', e);
      }
    }

    // 2. Constant-time timing-safe passkey comparison (single key or array)
    if (options.passKey && providedKey) {
      const allowedKeys = Array.isArray(options.passKey) ? options.passKey : [options.passKey];
      for (const validKey of allowedKeys) {
        if (await this.timingSafeCompare(providedKey, validKey)) {
          return { locked: false };
        }
      }
    }

    // User-Agent claims are spoofable and never bypass a route lock.

    const mode = options.mode || 'ghost';

    // Mode: 'ghost' - Stealth 404 Decoy
    if (mode === 'ghost') {
      return {
        locked: true,
        response: new NextResponse(
          options.customMessage
            ? `<!DOCTYPE html><html><head><title>404 Not Found</title></head><body><h1>404 Not Found</h1><p>${escapeHtml(options.customMessage)}</p></body></html>`
            : '<!DOCTYPE html><html><head><title>404 Not Found</title></head><body><h1>404 Not Found</h1></body></html>',
          {
            status: 404,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
              'Cache-Control': 'no-store, max-age=0',
            },
          }
        ),
      };
    }

    // Mode: 'block' - Explicit HTTP 403 Forbidden
    if (mode === 'block') {
      return {
        locked: true,
        response: new NextResponse(
          JSON.stringify({
            error: options.customMessage || 'Access restricted by Navigo Server Lock.',
            status: 403,
          }),
          {
            status: 403,
            headers: {
              'Content-Type': 'application/json',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
            },
          }
        ),
      };
    }

    // Mode: 'redirect' - HTTP 307 Temporary Redirect
    if (mode === 'redirect') {
      const safeTarget = resolveSafeUrl(options.redirectTo || '/', request.nextUrl.origin) || '/';
      const url = new URL(safeTarget, request.nextUrl.origin);
      return {
        locked: true,
        response: NextResponse.redirect(url),
      };
    }

    // Mode: 'noindex' - Page readable by users, search engines instructed not to index
    if (mode === 'noindex') {
      const response = NextResponse.next();
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
      return { locked: false, response };
    }

    return { locked: false };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DYNAMIC DISCOVERY GENERATION (Robots, LLMs, Agent Catalog)
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Generates a compliant robots.txt string.
   */
  public static generateRobotsTxt(options: NavigoDiscoveryOptions = {}): string {
    const origin = safeSiteOrigin(options.siteDomain);
    const sitemapCandidate = safeDiscoveryUrl(options.sitemapUrl || `${origin}/sitemap.xml`, origin);
    const sitemap = sitemapCandidate && new URL(sitemapCandidate).origin === origin
      ? sitemapCandidate
      : `${origin}/sitemap.xml`;
    // robots.txt is public policy, not access control. Avoid exposing admin/settings route names by default.
    const defaults = ['/api/', '/_next/'];
    const disallowed = (Array.isArray(options.disallowedPaths) ? options.disallowedPaths : defaults)
      .slice(0, 100)
      .map(path => safeDiscoveryPath(path, origin))
      .filter((path): path is string => path !== null);
    const disallowLines = disallowed.map(path => `Disallow: ${path}`).join('\n');

    return `# Universal Robots Directives (generated by Navigo)

User-agent: Googlebot
User-agent: Bingbot
User-agent: Slurp
User-agent: DuckDuckBot
User-agent: Baiduspider
User-agent: YandexBot
Allow: /
${disallowLines}

User-agent: GPTBot
User-agent: ChatGPT-User
User-agent: PerplexityBot
User-agent: ClaudeBot
User-agent: Google-Extended
User-agent: CCBot
Allow: /
Allow: /llms.txt
Allow: /.well-known/a-catalog.json
${disallowLines}

User-agent: *
Allow: /
${disallowLines}

Sitemap: ${sitemap}
`;
  }

  /** Generates a safe, bounded llms.txt description for AI crawlers. */
  public static generateLlmsTxt(options: NavigoDiscoveryOptions = {}): string {
    const origin = safeSiteOrigin(options.siteDomain);
    const name = cleanDiscoveryText(options.appName, 'Application', 160).replace(/[\r\n#]/g, ' ');
    const desc = cleanDiscoveryText(options.appDescription, 'Application powered by Navigo.', 1000);
    const tools = safePublicTools(options, origin);
    const toolsSection = tools.length
      ? `\n## Tools & Endpoints\n\n${tools.map(tool =>
          `- [${tool.name}](${tool.route}): ${tool.description}`
        ).join('\n')}`
      : '';
    const docs = safeDiscoveryUrl(options.documentationUrl, origin);
    return `# ${name}

> ${desc}
${toolsSection}

## Discovery & Standards

- Tool Catalog: /.well-known/a-catalog.json
- Robots Directives: /robots.txt
${docs ? `- Documentation: ${docs}` : ''}
`;
  }

  /** Generates a validated, JSON-serializable Agent Tool Catalog. */
  public static generateAgentCatalog(options: NavigoDiscoveryOptions = {}): Record<string, any> {
    const origin = safeSiteOrigin(options.siteDomain);
    const appName = cleanDiscoveryText(options.appName, 'Application', 160);
    return {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      name: appName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'application',
      version: '1.0.0',
      description: cleanDiscoveryText(options.appDescription, 'Agent Discovery Catalog', 1000),
      provider: { name: appName, url: origin },
      capabilities: {
        navigation: {
          engine: 'Navigo',
          version: '0.1.0',
          speculativePrefetch: true,
          crossTabSync: true,
          smartOriginResume: true,
        },
        tools: safePublicTools(options, origin),
      },
      documentation: { llms: '/llms.txt', robots: '/robots.txt' },
    };
  }

  /**
   * Automatically intercepts and serves `/robots.txt`, `/llms.txt`, and `/.well-known/a-catalog.json`.
   */
  public static handleDiscoveryRoutes(
    request: NextRequest,
    options: NavigoDiscoveryOptions = {}
  ): NextResponse | null {
    const pathname = request.nextUrl.pathname;

    if (pathname === '/robots.txt') {
      return new NextResponse(this.generateRobotsTxt(options), {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
      });
    }

    if (pathname === '/llms.txt') {
      return new NextResponse(this.generateLlmsTxt(options), {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
      });
    }

    if (pathname === '/.well-known/a-catalog.json') {
      return new NextResponse(JSON.stringify(this.generateAgentCatalog(options), null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
      });
    }

    return null;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // MULTI-PLATFORM MIDDLEWARE ADAPTORS
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Creates an optional Next.js Edge Middleware handler.
   *
   * @param config - Middleware configuration
   */
  public static createMiddleware(config: NavigoMiddlewareConfig = {}) {
    return async function middleware(request: NextRequest) {
      // 1. Dynamic discovery handling if enabled
      if (config.serveDiscovery) {
        const discovery = NavigoServer.handleDiscoveryRoutes(request, config.discoveryOptions);
        if (discovery) return discovery;
      }

      const pathname = request.nextUrl.pathname;
      const userAgent = request.headers.get('user-agent') || '';
      const botInfo = NavigoServer.detectBot(userAgent, request.headers);

      // 2. Block unauthorized scrapers if enabled
      if (config.blockScrapers === true && botInfo.classification === 'unauthorized_scraper') {
        return new NextResponse(
          JSON.stringify({
            error: 'Access denied: Automated scraper or security scanner detected.',
            reasons: botInfo.reasons,
          }),
          {
            status: 403,
            headers: {
              'Content-Type': 'application/json',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
            },
          }
        );
      }

      // 3. Evaluate custom route locks if defined
      if (config.lockedPaths && config.lockedPaths[pathname]) {
        const lock = await NavigoServer.evaluateRouteLock(request, config.lockedPaths[pathname]);
        if (lock.locked && lock.response) return lock.response;
      }

      // 4. Apply noindex header to configured private areas
      const shouldNoIndex = (config.noIndexPaths || []).some((prefix) => isPathWithinPrefix(pathname, prefix));

      const response = NextResponse.next();

      if (shouldNoIndex) {
        response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
      }

      // 5. Inject enterprise security headers if enabled
      if (config.securityHeaders !== false) {
        response.headers.set('X-Frame-Options', 'SAMEORIGIN');
        response.headers.set('X-Content-Type-Options', 'nosniff');
        response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
        if (request.nextUrl.protocol === 'https:') {
          response.headers.set(
            'Strict-Transport-Security',
            'max-age=31536000'
          );
        }
      }

      return response;
    };
  }

  /**
   * Creates an optional Next.js 16+ Proxy handler (`src/proxy.ts`).
   * Successor to the Next.js `middleware.ts` file convention.
   *
   * @param config - Proxy configuration
   */
  public static createProxy(config: NavigoMiddlewareConfig = {}) {
    return this.createMiddleware(config);
  }

  /**
   * Universal Web Fetch handler (Cloudflare Workers, Deno, Bun, Fastly).
   *
   * @param config - Middleware configuration
   */
  public static createWebHandler(config: NavigoMiddlewareConfig = {}) {
    return async function handleRequest(request: Request): Promise<Response | null> {
      const url = new URL(request.url);
      const userAgent = request.headers.get('user-agent') || '';
      const botInfo = NavigoServer.detectBot(userAgent, request.headers);

      if (config.blockScrapers === true && botInfo.classification === 'unauthorized_scraper') {
        return new Response(
          JSON.stringify({ error: 'Access denied: Automated scraper detected.' }),
          {
            status: 403,
            headers: {
              'Content-Type': 'application/json',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
            },
          }
        );
      }

      return null;
    };
  }

  /**
   * Universal Express & Connect middleware handler.
   *
   * @param config - Middleware configuration
   */
  public static createExpressMiddleware(config: NavigoMiddlewareConfig = {}) {
    return function expressMiddleware(req: any, res: any, next: () => void) {
      const userAgent = req.headers['user-agent'] || '';
      const botInfo = NavigoServer.detectBot(userAgent, req.headers);

      if (config.blockScrapers === true && botInfo.classification === 'unauthorized_scraper') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        res.status(403).send(JSON.stringify({ error: 'Access denied: Automated scraper detected.' }));
        return;
      }

      if (config.securityHeaders !== false) {
        res.setHeader('X-Frame-Options', 'SAMEORIGIN');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      }

      next();
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SEO HELPERS
  // ─────────────────────────────────────────────────────────────────────────────

  public static generateCanonicalUrl(path: string, siteDomain = 'https://example.com'): string {
    const origin = safeSiteOrigin(siteDomain);
    const safePath = resolveSafeUrl(path, origin) || '/';
    const pathname = new URL(safePath, origin).pathname;
    return new URL(pathname, origin).href;
  }

  public static generateJsonLdBreadcrumbs(
    breadcrumbs: NavigoBreadcrumb[],
    siteDomain = 'https://example.com'
  ): Record<string, any> {
    const origin = safeSiteOrigin(siteDomain);
    const items = Array.isArray(breadcrumbs) ? breadcrumbs.slice(0, 50) : [];
    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items.map((crumb, index) => {
        const safePath = resolveSafeUrl(crumb?.href || '/', origin) || '/';
        const pathname = new URL(safePath, origin).pathname;
        return {
          '@type': 'ListItem',
          position: index + 1,
          name: cleanDiscoveryText(crumb?.label, 'Page', 160),
          item: new URL(pathname, origin).href,
        };
      }),
    };
  }
}
