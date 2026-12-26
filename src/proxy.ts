import { NavigoServer } from '@/lib/navigo/server';

/**
 * Next.js 16+ Proxy Handler powered by Navigo Server Engine
 * (Replaces deprecated middleware.ts file convention)
 *
 * Capabilities:
 * - Applies platform security and indexing headers; bot labels are advisory only
 * - Applies noindex & no-cache headers to private/dashboard/api areas
 * - Injects enterprise security headers (COOP, HSTS, XFO, nosniff, Referrer-Policy)
 * - Never treats a User-Agent string as verified identity or authorization
 */
export const proxy = NavigoServer.createProxy({
  // User-Agent strings are spoofable and missing/custom values are common in legitimate clients.
  // Keep heuristic classification in observe-only mode; enforce access in authenticated handlers.
  blockScrapers: false,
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
