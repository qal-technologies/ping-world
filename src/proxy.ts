import { NavigoServer } from '@/lib/navigo/server';

/**
 * Next.js 16+ Proxy Handler powered by Navigo Server Engine
 * (Replaces deprecated middleware.ts file convention)
 *
 * Capabilities:
 * - Defends against aggressive malicious scanners and unauthorized scrapers
 * - Applies noindex & no-cache headers to private/dashboard/api areas
 * - Injects enterprise security headers (COOP, HSTS, XFO, nosniff, Referrer-Policy)
 * - Allows certified search engines and authorized AI search crawlers to index public pages
 */
export const proxy = NavigoServer.createProxy({
  blockScrapers: true,
  noIndexPaths: [
    '/settings',
    '/composer/history',
    '/api/call',
    '/api/checkout',
  ],
  securityHeaders: true,
});

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public assets like images, fonts
     */
    '/((?!_next/static|_next/image|favicon.ico|images/|icons/).*)',
  ],
};

export default proxy;
