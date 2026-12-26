import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getWebSecurityHeaders } from "@ping-world/navigo/server";

/**
 * Next.js 16 Proxy adapter for Navigo's framework-independent Web security
 * primitives. User-Agent classification is deliberately not used as an
 * authorization mechanism: crawler claims are spoofable and legitimate
 * automation, assistive technology and API clients must not be blocked by
 * default.
 */
const securityOptions = {
  noIndexPaths: [
    "/settings",
    "/composer/history",
    "/api/call",
    "/api/checkout",
  ],
  securityHeaders: true,
} as const;

/**
 * Applies privacy/indexing and conservative response headers to matched routes.
 * Authentication and authorization remain in the owning page/API and database.
 */
export async function proxy(request: NextRequest) {
  const response = NextResponse.next();
  for (const [name, value] of getWebSecurityHeaders(request, securityOptions)) {
    if (!response.headers.has(name)) response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|icons/).*)",
  ],
};

export default proxy;
