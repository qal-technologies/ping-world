import type { BotDetectionResult } from "./server-types.js";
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
/**
 * Classifies User-Agent claims for analytics and policy hints only.
 * User-Agent strings are spoofable and never establish verified identity.
 */
export declare function classifyUserAgent(userAgent: string | null | undefined): BotDetectionResult;
/** Matches encoded or plain paths on segment boundaries; malformed paths fail closed. */
export declare function isPathWithinPrefix(pathname: string, configured: string): boolean;
/** Returns headers that a host adapter should merge into its outgoing response. */
export declare function getWebSecurityHeaders(request: Request, options?: NavigoServerOptions): Headers;
/** Merges Navigo response headers while preserving the host response body and status. */
export declare function applyWebSecurityHeaders(response: Response, request: Request, options?: NavigoServerOptions): Response;
/**
 * Creates a standard Web Fetch authorization gate. Returns null to continue
 * the host framework pipeline, or a Response to terminate it. This is not a
 * replacement for authorization in the application’s own data/API handlers.
 */
export declare function createWebSecurityHandler(options?: NavigoServerOptions): (request: Request) => Promise<Response | null>;
/**
 * Wraps a Web Fetch application handler with Navigo's optional request policy
 * and response headers. Authentication must be supplied by the host app.
 */
export declare function withNavigoServer(handler: (request: Request) => Response | Promise<Response>, options?: NavigoServerOptions): (request: Request) => Promise<Response>;
//# sourceMappingURL=server.d.ts.map