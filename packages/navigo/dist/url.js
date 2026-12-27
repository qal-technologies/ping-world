const DANGEROUS_PROTOCOL = /^(?:javascript|vbscript|data|file|blob):/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const ENCODED_PATH_SEPARATOR_OR_CONTROL = /%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i;
const DOUBLE_ENCODED_PATH_SEPARATOR_OR_CONTROL = /(?:%25)+(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i;
const MAX_QUERY_ENTRIES = 100;
const MAX_QUERY_ARRAY_ITEMS = 100;
const MAX_QUERY_VALUE_LENGTH = 4096;
const MAX_QUERY_KEY_LENGTH = 256;
const MAX_URL_LENGTH = 8192;
/** Rejects literal, encoded and multiply encoded dot segments before URL normalization. */
function hasUnsafePathSegment(rawValue) {
    let rawPath = rawValue.split(/[?#]/, 1)[0] ?? "";
    if (/^https?:\/\//i.test(rawPath)) {
        const match = rawPath.match(/^https?:\/\/[^/]*(\/.*)?$/i);
        rawPath = match?.[1] ?? "/";
    }
    for (const rawSegment of rawPath.split("/")) {
        let segment = rawSegment;
        for (let depth = 0; depth < 3; depth++) {
            try {
                segment = decodeURIComponent(segment);
            }
            catch {
                return true;
            }
            if (segment === "." ||
                segment === ".." ||
                segment.includes("/") ||
                segment.includes("\\") ||
                CONTROL_CHARS.test(segment))
                return true;
            if (!segment.includes("%"))
                break;
        }
        if (DOUBLE_ENCODED_PATH_SEPARATOR_OR_CONTROL.test(rawSegment))
            return true;
    }
    return false;
}
/**
 * Resolves a navigation target to a same-origin URL string.
 * Rejects credentials, protocol-relative URLs, dangerous schemes, encoded path
 * separators/control characters and malformed destinations.
 */
export function resolveSafeUrl(target, origin, maxLength = MAX_URL_LENGTH) {
    if (!Number.isSafeInteger(maxLength) || maxLength < 1 || maxLength > 32768)
        return null;
    if (typeof origin !== "string" || !origin.trim())
        return null;
    let base;
    try {
        base = new URL(origin);
    }
    catch {
        return null;
    }
    if ((base.protocol !== "https:" && base.protocol !== "http:") ||
        base.username || base.password ||
        base.pathname !== "/" || base.search || base.hash)
        return null;
    let raw = null;
    try {
        raw = typeof target === "string"
            ? target
            : target && typeof target === "object" && typeof target.href === "string"
                ? target.href
                : null;
    }
    catch {
        return null;
    }
    if (typeof raw !== "string")
        return null;
    const value = raw.trim();
    if (!value ||
        value.length > maxLength ||
        CONTROL_CHARS.test(value) ||
        DANGEROUS_PROTOCOL.test(value) ||
        value.startsWith("//") ||
        value.startsWith("\\") ||
        value.includes("\\") ||
        hasUnsafePathSegment(value))
        return null;
    try {
        const resolved = new URL(value, base.origin + "/");
        if (resolved.origin !== base.origin ||
            resolved.username ||
            resolved.password ||
            (resolved.protocol !== "http:" && resolved.protocol !== "https:") ||
            ENCODED_PATH_SEPARATOR_OR_CONTROL.test(resolved.pathname))
            return null;
        const path = resolved.pathname || "/";
        if (!path.startsWith("/"))
            return null;
        const result = path + resolved.search + resolved.hash;
        return result.length <= maxLength ? result : null;
    }
    catch {
        return null;
    }
}
/** Validates and appends bounded query parameters without corrupting fragments. */
export function appendQueryParams(path, params, maxLength = MAX_URL_LENGTH) {
    const safePath = resolveSafeUrl(path, "https://navigo.invalid", maxLength);
    if (!safePath)
        throw new TypeError("Query parameters can only be appended to a safe same-origin path.");
    if (!params || typeof params !== "object" || Array.isArray(params)) {
        throw new TypeError("Query parameters must be a plain record.");
    }
    const url = new URL(safePath, "https://navigo.invalid");
    const entries = Object.entries(params);
    if (entries.length > MAX_QUERY_ENTRIES)
        throw new RangeError("Too many query parameters.");
    for (const [key, value] of entries) {
        if (value === undefined || value === null)
            continue;
        if (!key || key.length > MAX_QUERY_KEY_LENGTH || CONTROL_CHARS.test(key))
            throw new RangeError("Invalid query parameter key.");
        if (Array.isArray(value)) {
            if (value.length > MAX_QUERY_ARRAY_ITEMS)
                throw new RangeError("Too many values for query parameter.");
            for (const item of value)
                url.searchParams.append(key, normalizeQueryValue(item));
        }
        else {
            url.searchParams.set(key, normalizeQueryValue(value));
        }
    }
    const result = url.pathname + url.search + url.hash;
    if (result.length > maxLength)
        throw new RangeError("Resulting URL is too long.");
    return result;
}
/** Serializes bounded query parameters using URLSearchParams semantics. */
export function buildQueryString(params) {
    const query = new URLSearchParams();
    if (!params || typeof params !== "object" || Array.isArray(params)) {
        throw new TypeError("Query parameters must be a plain record.");
    }
    const entries = Object.entries(params);
    if (entries.length > MAX_QUERY_ENTRIES)
        throw new RangeError("Too many query parameters.");
    for (const [key, value] of entries) {
        if (value === undefined || value === null)
            continue;
        if (!key || key.length > MAX_QUERY_KEY_LENGTH || CONTROL_CHARS.test(key))
            throw new RangeError("Invalid query parameter key.");
        if (Array.isArray(value)) {
            if (value.length > MAX_QUERY_ARRAY_ITEMS)
                throw new RangeError("Too many values for query parameter.");
            value.forEach(item => query.append(key, normalizeQueryValue(item)));
        }
        else {
            query.set(key, normalizeQueryValue(value));
        }
    }
    const result = query.toString();
    if (result.length > MAX_URL_LENGTH)
        throw new RangeError("Query string is too long.");
    return result ? "?" + result : "";
}
function normalizeQueryValue(value) {
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
        throw new TypeError("Query values must be strings, finite numbers or booleans.");
    }
    if (typeof value === "number" && !Number.isFinite(value)) {
        throw new TypeError("Query numbers must be finite.");
    }
    const normalized = String(value);
    if (normalized.length > MAX_QUERY_VALUE_LENGTH || CONTROL_CHARS.test(normalized)) {
        throw new RangeError("Query value is invalid or too long.");
    }
    return normalized;
}
function decodePathSegment(segment) {
    try {
        const decoded = decodeURIComponent(segment);
        if (decoded === "." || decoded === "..")
            return null;
        if (decoded.includes("/") ||
            decoded.includes("\\") ||
            CONTROL_CHARS.test(decoded) ||
            ENCODED_PATH_SEPARATOR_OR_CONTROL.test(decoded) ||
            DOUBLE_ENCODED_PATH_SEPARATOR_OR_CONTROL.test(segment))
            return null;
        return decoded;
    }
    catch {
        return null;
    }
}
/**
 * Validates a route pattern independently of a NavigationEngine instance.
 * Throws a descriptive TypeError so compatibility facades can preflight rules
 * before mutating their own registries.
 */
export function validateRoutePattern(pattern) {
    if (typeof pattern !== "string" || !pattern.trim() || pattern.length > 512 ||
        !pattern.startsWith("/") || pattern.startsWith("//") ||
        /[?#\u0000-\u001f\u007f]/.test(pattern) || pattern.includes("\\"))
        throw new TypeError("A route rule requires a safe absolute path pattern.");
    const segments = pattern.split("/").filter(Boolean);
    const parameterNames = new Set();
    for (let index = 0; index < segments.length; index++) {
        const segment = segments[index];
        if (segment === "*" || segment === "**") {
            if (segment === "**" && index !== segments.length - 1) {
                throw new TypeError("A catch-all route wildcard must be the final segment.");
            }
            continue;
        }
        if (segment.includes("*"))
            throw new TypeError("Route wildcards must occupy a complete path segment.");
        if (segment.startsWith(":")) {
            const name = segment.slice(1);
            if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ||
                ["__proto__", "prototype", "constructor"].includes(name) ||
                parameterNames.has(name)) {
                throw new TypeError("Route parameter names must be unique safe identifiers.");
            }
            parameterNames.add(name);
        }
        else if (decodePathSegment(segment) === null) {
            throw new TypeError("Route pattern contains an unsafe or malformed path segment.");
        }
    }
}
/**
 * Matches exact, named-segment (:id), single-segment (*) and terminal catch-all
 * (**) patterns. Malformed encodings and unsafe parameter names never match.
 */
export function matchRoutePattern(pattern, pathname) {
    const empty = { matches: false, params: {} };
    if (typeof pattern !== "string" ||
        typeof pathname !== "string" ||
        !pattern ||
        !pathname ||
        pattern.startsWith("//") ||
        pattern.includes("\\") ||
        pattern.length > 512 ||
        pathname.length > MAX_URL_LENGTH ||
        CONTROL_CHARS.test(pattern) ||
        CONTROL_CHARS.test(pathname))
        return empty;
    const clean = (value) => {
        const withoutQuery = value.split(/[?#]/, 1)[0] || "/";
        const normalized = "/" + withoutQuery.split("/").filter(Boolean).join("/");
        return normalized.length > 1 ? normalized.replace(/\/$/, "") : "/";
    };
    const patternPath = clean(pattern);
    const actualPath = clean(pathname);
    const expected = patternPath.split("/").filter(Boolean);
    const actual = actualPath.split("/").filter(Boolean);
    const params = {};
    // Validate every actual segment before a catch-all can short-circuit matching.
    if (actual.some(segment => decodePathSegment(segment) === null))
        return empty;
    for (let i = 0; i < expected.length; i++) {
        const token = expected[i];
        if (token === "**") {
            return i === expected.length - 1
                ? { matches: true, params }
                : empty;
        }
        if (i >= actual.length)
            return empty;
        const rawSegment = actual[i];
        const segment = decodePathSegment(rawSegment);
        if (segment === null)
            return empty;
        if (token === "*")
            continue;
        if (token.startsWith(":")) {
            const key = token.slice(1);
            if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ||
                key === "__proto__" || key === "prototype" || key === "constructor" ||
                Object.hasOwn(params, key))
                return empty;
            params[key] = segment;
        }
        else {
            const expectedSegment = decodePathSegment(token);
            if (expectedSegment === null || expectedSegment !== segment)
                return empty;
        }
    }
    return expected.length === actual.length ? { matches: true, params } : empty;
}
//# sourceMappingURL=url.js.map