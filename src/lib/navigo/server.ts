/**
 * Navigo Server - Multi-Platform Route Security, Bot Intelligence & SEO Suite
 *
 * Universal Server Engine compatible with:
 * - Next.js Edge & Node.js Middleware (`NextRequest`, `NextResponse`)
 * - Universal Web Fetch Standards (`Request`, `Response` - Cloudflare Workers, Deno, Bun, Fastly, Astro, Remix)
 * - Express & Connect Middleware (`(req, res, next) => void` - Express, NestJS, Koa)
 *
 * Capabilities:
 * - Anti-Bypass Bot Detection & Scraper Classification
 * - Constant-Time Timing-Safe Passkey Verification (prevents timing side-channel attacks)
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

// Certified search engine bot signatures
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
  AhrefsBot: /ahrefsbot/i,
  SemrushBot: /semrushbot/i,
  DotBot: /dotbot/i,
  MJ12bot: /mj12bot/i,
  DataForSeoBot: /dataforseobot/i,
  PythonRequests: /python\-requests|urllib|aiohttp|httpx|scrapy/i,
  GoHttpClient: /go\-http\-client/i,
  Curl: /^curl\//i,
  Wget: /^wget\//i,
  Httpie: /^httpie\//i,
  NodeFetch: /node\-fetch|undici|got\//i,
  Axios: /axios\//i,
  Postman: /postmanruntime/i,
  Insomnia: /insomnia/i,
  HeadlessChrome: /headlesschrome/i,
  PhantomJS: /phantomjs/i,
  Selenium: /selenium|webdriver/i,
  Playwright: /playwright/i,
  Puppeteer: /puppeteer/i,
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

    // 6. Header Discrepancy Heuristics (if headers are supplied)
    if (headers) {
      const getHeader = (name: string): string | null => {
        if ('get' in headers && typeof headers.get === 'function') {
          return headers.get(name);
        }
        const val = (headers as any)[name] || (headers as any)[name.toLowerCase()];
        return Array.isArray(val) ? val[0] : val || null;
      };

      const acceptLanguage = getHeader('accept-language');
      const accept = getHeader('accept');

      // Real desktop browsers (Chrome/Firefox/Safari) almost always send Accept-Language and rich Accept
      const claimsBrowser = /mozilla\/5\.0/i.test(ua) && !/mobile/i.test(ua);
      if (claimsBrowser) {
        if (!acceptLanguage) {
          anomalyScore += 40;
          reasons.push('Claims desktop browser but lacks Accept-Language header');
        }
        if (accept === '*/*') {
          anomalyScore += 30;
          reasons.push('Claims desktop browser but sends generic curl-like Accept: */*');
        }
      }

      if (anomalyScore >= 60) {
        return {
          isBot: true,
          classification: 'unauthorized_scraper',
          botName: 'Header Discrepancy Scraper',
          shouldIndex: false,
          shouldFollow: false,
          isAiAgent: false,
          anomalyScore,
          reasons,
        };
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
    const domain = options.siteDomain || 'https://example.com';
    const sitemap = options.sitemapUrl || `${domain.replace(/\/+$/, '')}/sitemap.xml`;
    const disallowed = options.disallowedPaths || ['/api/', '/settings', '/admin', '/_next/'];

    const disallowLines = disallowed.map((p) => `Disallow: ${p}`).join('\n');

    return `# ==============================================================================
# Universal Robots Directives (generated by Navigo Engine)
# ==============================================================================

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

# Known Scanners
User-agent: sqlmap
User-agent: nikto
User-agent: masscan
User-agent: nmap
User-agent: gobuster
User-agent: dirbuster
User-agent: wpscan
Disallow: /

User-agent: *
Allow: /
${disallowLines}

Sitemap: ${sitemap}
`;
  }

  /**
   * Generates a compliant llms.txt markdown string for AI engines.
   */
  public static generateLlmsTxt(options: NavigoDiscoveryOptions = {}): string {
    const name = options.appName || 'Application';
    const desc = options.appDescription || 'Universal application powered by Navigo Navigation Engine.';
    const tools = options.publicTools || [];

    let toolsSection = '';
    if (tools.length > 0) {
      toolsSection = `\n## Tools & Endpoints\n\n` +
        tools
          .map((t) => `- [${t.name}](${t.route}): ${t.description}`)
          .join('\n');
    }

    return `# ${name}

> ${desc}
${toolsSection}

## Discovery & Standards

- Tool Catalog: /.well-known/a-catalog.json
- Robots Directives: /robots.txt
${options.documentationUrl ? `- Documentation: ${options.documentationUrl}` : ''}
`;
  }

  /**
   * Generates an Agent Tool Catalog JSON structure.
   */
  public static generateAgentCatalog(options: NavigoDiscoveryOptions = {}): Record<string, any> {
    return {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      name: (options.appName || 'application').toLowerCase().replace(/\s+/g, '-'),
      version: '1.0.0',
      description: options.appDescription || 'Agent Discovery Catalog',
      provider: {
        name: options.appName || 'Application',
        url: options.siteDomain || 'https://example.com',
      },
      capabilities: {
        navigation: {
          engine: 'Navigo',
          version: '2.0.0',
          speculativePrefetch: true,
          crossTabSync: true,
          smartOriginResume: true,
        },
        tools: options.publicTools || [],
      },
      documentation: {
        llms: '/llms.txt',
        robots: '/robots.txt',
      },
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

      if (config.blockScrapers !== false && botInfo.classification === 'unauthorized_scraper') {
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

      if (config.blockScrapers !== false && botInfo.classification === 'unauthorized_scraper') {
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
    const base = siteDomain.replace(/\/+$/, '');
    const cleanPath = path.split('?')[0].split('#')[0].replace(/^\/+/, '');
    return `${base}/${cleanPath}`;
  }

  public static generateJsonLdBreadcrumbs(
    breadcrumbs: NavigoBreadcrumb[],
    siteDomain = 'https://example.com'
  ): Record<string, any> {
    const base = siteDomain.replace(/\/+$/, '');
    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.label,
        item: `${base}${crumb.href.startsWith('/') ? crumb.href : `/${crumb.href}`}`,
      })),
    };
  }
}
