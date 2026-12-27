import type { NavigationTarget, QueryParams, RouteParams } from "./types.js";
/**
 * Resolves a navigation target to a same-origin URL string.
 * Rejects credentials, protocol-relative URLs, dangerous schemes, encoded path
 * separators/control characters and malformed destinations.
 */
export declare function resolveSafeUrl(target: NavigationTarget, origin: string, maxLength?: number): string | null;
/** Validates and appends bounded query parameters without corrupting fragments. */
export declare function appendQueryParams(path: string, params: QueryParams, maxLength?: number): string;
/** Serializes bounded query parameters using URLSearchParams semantics. */
export declare function buildQueryString(params: QueryParams): string;
/**
 * Validates a route pattern independently of a NavigationEngine instance.
 * Throws a descriptive TypeError so compatibility facades can preflight rules
 * before mutating their own registries.
 */
export declare function validateRoutePattern(pattern: string): void;
/**
 * Matches exact, named-segment (:id), single-segment (*) and terminal catch-all
 * (**) patterns. Malformed encodings and unsafe parameter names never match.
 */
export declare function matchRoutePattern(pattern: string, pathname: string): {
    matches: boolean;
    params: RouteParams;
};
//# sourceMappingURL=url.d.ts.map