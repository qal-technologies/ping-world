import { appendQueryParams, matchRoutePattern, resolveSafeUrl, validateRoutePattern } from "./url.js";
import { MemoryStorage } from "./storage.js";
/**
 * Isolated navigation policy engine with explicit adapters, fail-closed guards,
 * redirect-loop protection, cancellation, bounded history and disposal.
 *
 * Client guards are UX controls only. Protected data and APIs must authorize
 * every request independently on the server.
 */
export class NavigationEngine {
    origin;
    basePath;
    prefix;
    defaultRoute;
    maxHistoryEntries;
    maxRouteRules;
    maxUrlLength;
    maxRedirects;
    guardTimeoutMs;
    navigationTimeoutMs;
    storage;
    adapter;
    adapterUnsubscribe;
    rules = new Map();
    beforeHooks = new Set();
    afterHooks = new Set();
    history = [];
    lastKnownUrl;
    listeners = new Set();
    disposed = false;
    activeNavigation = null;
    pendingInternalUrls = new Set();
    commitTail = Promise.resolve();
    constructor(options) {
        if (!options || typeof options.origin !== "string") {
            throw new TypeError("Navigo requires an HTTP or HTTPS origin.");
        }
        const parsedOrigin = new URL(options.origin);
        if ((parsedOrigin.protocol !== "https:" && parsedOrigin.protocol !== "http:") ||
            parsedOrigin.username || parsedOrigin.password ||
            parsedOrigin.pathname !== "/" || parsedOrigin.search || parsedOrigin.hash) {
            throw new TypeError("Navigo origin must be a credential-free HTTP(S) origin without path, query or fragment.");
        }
        this.origin = parsedOrigin.origin;
        this.basePath = this.normalizeBasePath(options.basePath ?? "/");
        this.prefix = this.validatePrefix(options.storagePrefix ?? "navigo:");
        this.maxHistoryEntries = this.boundedInteger(options.maxHistoryEntries, 50, 1, 500);
        this.maxRouteRules = this.boundedInteger(options.maxRouteRules, 512, 1, 5000);
        this.maxUrlLength = this.boundedInteger(options.maxUrlLength, 8192, 256, 32768);
        this.maxRedirects = this.boundedInteger(options.maxRedirects, 8, 0, 32);
        this.guardTimeoutMs = this.boundedInteger(options.guardTimeoutMs, 10000, 1, 120000);
        this.navigationTimeoutMs = this.boundedInteger(options.navigationTimeoutMs, 30000, 1, 120000);
        this.storage = options.storage ?? new MemoryStorage();
        const defaultRoute = this.resolve(options.defaultRoute ?? "/");
        if (!defaultRoute)
            throw new TypeError("Navigo defaultRoute must be a safe same-origin path.");
        this.defaultRoute = defaultRoute;
        this.lastKnownUrl = this.sanitizeStoredUrl(defaultRoute) ?? defaultRoute;
        this.restoreHistory();
        this.setAdapter(options.adapter);
    }
    /** Returns the canonical configured origin. */
    getOrigin() { this.assertActive(); return this.origin; }
    /** Returns the normalized application mount path. */
    getBasePath() { this.assertActive(); return this.basePath; }
    /** Replaces the host adapter while retaining registered rules and history. */
    setAdapter(adapter) {
        this.assertActive();
        if (adapter && (typeof adapter.getCurrentUrl !== "function" ||
            typeof adapter.navigate !== "function" ||
            (adapter.subscribe !== undefined && typeof adapter.subscribe !== "function")))
            throw new TypeError("Navigo adapter must provide getCurrentUrl and navigate functions.");
        // Prepare the new subscription before disturbing the active adapter. A
        // broken subscribe implementation must not leave the engine half-switched.
        let nextUnsubscribe;
        if (adapter?.subscribe) {
            const cleanup = adapter.subscribe((url) => this.recordExternalLocation(url));
            if (cleanup !== undefined && typeof cleanup !== "function") {
                throw new TypeError("Navigo adapter subscribe must return a cleanup function.");
            }
            nextUnsubscribe = cleanup;
        }
        this.activeNavigation?.abort("Navigation adapter was replaced.");
        try {
            this.adapterUnsubscribe?.();
        }
        catch { /* adapter cleanup is best-effort */ }
        this.adapter = adapter;
        this.adapterUnsubscribe = nextUnsubscribe;
        if (adapter)
            this.recordExternalLocation(this.safeCurrentUrl());
    }
    /** Registers or replaces a validated route guard. */
    registerRule(rule) {
        this.assertActive();
        if (!rule || typeof rule.guard !== "function") {
            throw new TypeError("A route rule requires a safe absolute path pattern and guard function.");
        }
        validateRoutePattern(rule.pattern);
        if (!this.rules.has(rule.pattern) && this.rules.size >= this.maxRouteRules) {
            throw new RangeError("Navigo route rule limit reached.");
        }
        if (rule.fallback !== undefined && !this.resolve(rule.fallback)) {
            throw new TypeError("A route rule fallback must be a safe same-origin path.");
        }
        this.rules.set(rule.pattern, Object.freeze({
            pattern: rule.pattern,
            guard: rule.guard,
            ...(rule.fallback !== undefined ? { fallback: rule.fallback } : {}),
        }));
    }
    /**
     * Registers route guards in the supplied evaluation order.
     * Registration is atomic: an invalid rule never leaves a partially updated
     * policy set behind.
     */
    registerRules(rules) {
        this.assertActive();
        if (!Array.isArray(rules))
            throw new TypeError("Navigo rules must be supplied as an array.");
        const previous = new Map(this.rules);
        try {
            for (const rule of rules)
                this.registerRule(rule);
        }
        catch (error) {
            this.rules.clear();
            for (const [pattern, rule] of previous)
                this.rules.set(pattern, rule);
            throw error;
        }
    }
    /** Removes a registered rule by its original pattern. */
    unregisterRule(pattern) { this.assertActive(); return this.rules.delete(pattern); }
    /** Removes all registered route guards. */
    clearRules() { this.assertActive(); this.rules.clear(); }
    /** Registers a before-navigation hook and returns an idempotent unsubscribe. */
    beforeEach(hook) {
        this.assertActive();
        if (typeof hook !== "function")
            throw new TypeError("Navigation hook must be a function.");
        this.beforeHooks.add(hook);
        let active = true;
        return () => { if (active) {
            active = false;
            this.beforeHooks.delete(hook);
        } };
    }
    /** Registers an after-navigation observer and returns an idempotent unsubscribe. */
    afterEach(hook) {
        this.assertActive();
        if (typeof hook !== "function")
            throw new TypeError("Navigation hook must be a function.");
        this.afterHooks.add(hook);
        let active = true;
        return () => { if (active) {
            active = false;
            this.afterHooks.delete(hook);
        } };
    }
    /** Resolves a target to a safe same-origin path and applies basePath once. */
    resolve(target) {
        const resolved = resolveSafeUrl(target, this.origin, this.maxUrlLength);
        if (!resolved || resolved.length > this.maxUrlLength)
            return null;
        if (this.basePath === "/")
            return resolved;
        try {
            const url = new URL(resolved, this.origin);
            if (url.pathname === this.basePath || url.pathname.startsWith(this.basePath + "/"))
                return resolved;
            const result = this.basePath + (url.pathname === "/" ? "" : url.pathname) + url.search + url.hash;
            return result.length <= this.maxUrlLength ? result : null;
        }
        catch {
            return null;
        }
    }
    /**
     * Evaluates guards and hooks, following validated redirects up to maxRedirects.
     * Latest navigation wins. Guards receive an AbortSignal and have a hard timeout.
     */
    async navigate(target, options = {}) {
        this.assertActive();
        let initial = this.resolve(target);
        if (!initial)
            return { ok: false, reason: "invalid-target" };
        try {
            if (options.params)
                initial = appendQueryParams(initial, options.params, this.maxUrlLength);
        }
        catch {
            return { ok: false, reason: "invalid-target" };
        }
        if (initial.length > this.maxUrlLength || !this.resolve(initial)) {
            return { ok: false, reason: "invalid-target" };
        }
        const navigationStateResult = this.sanitizeNavigationState(options.state);
        if (navigationStateResult === null)
            return { ok: false, reason: "invalid-target" };
        const navigationState = navigationStateResult;
        const from = this.adapter ? this.safeCurrentUrl() : this.defaultRoute;
        const controller = new AbortController();
        this.activeNavigation?.abort("Superseded by a newer navigation.");
        this.activeNavigation = controller;
        const abortFromCaller = () => controller.abort(options.signal?.reason);
        if (options.signal?.aborted)
            abortFromCaller();
        else
            options.signal?.addEventListener("abort", abortFromCaller, { once: true });
        const redirectChain = [];
        let destination = initial;
        try {
            while (true) {
                if (controller.signal.aborted)
                    return { ok: false, reason: "cancelled", url: destination, redirectChain };
                if (redirectChain.includes(destination)) {
                    return { ok: false, reason: "redirect-loop", url: destination, redirectChain };
                }
                const pathname = new URL(destination, this.origin).pathname;
                const routePath = this.basePath === "/" ? pathname :
                    pathname === this.basePath ? "/" :
                        pathname.startsWith(this.basePath + "/") ? pathname.slice(this.basePath.length) : pathname;
                const baseContext = {
                    to: destination, from, signal: controller.signal, meta: options.meta,
                };
                let redirect = null;
                if (options.guard !== undefined) {
                    const result = await this.evaluate(() => typeof options.guard === "boolean" ? options.guard : options.guard(baseContext), controller.signal);
                    if (result.kind === "timeout") {
                        controller.abort("Navigation policy timed out.");
                        return { ok: false, reason: "timeout", url: destination, redirectChain };
                    }
                    if (result.kind === "cancelled")
                        return { ok: false, reason: "cancelled", url: destination, redirectChain };
                    if (result.kind === "error")
                        return { ok: false, reason: "blocked", url: destination, error: result.error, redirectChain };
                    if (typeof result.value === "string")
                        redirect = result.value;
                    else if (result.value !== true)
                        return { ok: false, reason: "blocked", url: destination, redirectChain };
                }
                if (!redirect) {
                    for (const rule of [...this.rules.values()]) {
                        const match = matchRoutePattern(rule.pattern, routePath);
                        if (!match.matches)
                            continue;
                        const context = { ...baseContext, params: match.params };
                        const result = await this.evaluate(() => rule.guard(context), controller.signal);
                        if (result.kind === "timeout") {
                            controller.abort("Navigation policy timed out.");
                            return { ok: false, reason: "timeout", url: destination, redirectChain };
                        }
                        if (result.kind === "cancelled")
                            return { ok: false, reason: "cancelled", url: destination, redirectChain };
                        if (result.kind === "error")
                            return { ok: false, reason: "blocked", url: destination, error: result.error, redirectChain };
                        if (result.value !== true) {
                            if (typeof result.value === "string")
                                redirect = result.value;
                            else if (rule.fallback)
                                redirect = rule.fallback;
                            else
                                return { ok: false, reason: "blocked", url: destination, redirectChain };
                            break;
                        }
                    }
                }
                if (controller.signal.aborted)
                    return { ok: false, reason: "cancelled", url: destination, redirectChain };
                if (redirect) {
                    if (redirectChain.length >= this.maxRedirects) {
                        return { ok: false, reason: "redirect-loop", url: destination, redirectChain };
                    }
                    const safeRedirect = this.resolve(redirect);
                    if (!safeRedirect)
                        return { ok: false, reason: "invalid-target", url: destination, redirectChain };
                    redirectChain.push(destination);
                    destination = safeRedirect;
                    continue;
                }
                const context = { ...baseContext };
                for (const hook of [...this.beforeHooks]) {
                    const result = await this.evaluate(() => hook(context), controller.signal);
                    if (result.kind === "timeout") {
                        controller.abort("Navigation policy timed out.");
                        return { ok: false, reason: "timeout", url: destination, redirectChain };
                    }
                    if (result.kind === "cancelled")
                        return { ok: false, reason: "cancelled", url: destination, redirectChain };
                    if (result.kind === "error")
                        return { ok: false, reason: "blocked", url: destination, error: result.error, redirectChain };
                    if (result.value === false)
                        return { ok: false, reason: "blocked", url: destination, redirectChain };
                }
                if (controller.signal.aborted)
                    return { ok: false, reason: "cancelled", url: destination, redirectChain };
                if (!this.adapter)
                    return { ok: false, reason: "adapter-unavailable", url: destination, redirectChain };
                const committed = await this.commitNavigation(destination, { ...options, state: navigationState }, controller);
                if (committed.kind === "timeout") {
                    controller.abort("Navigation adapter timed out.");
                    return { ok: false, reason: "timeout", url: destination, redirectChain };
                }
                if (committed.kind === "cancelled") {
                    return { ok: false, reason: "cancelled", url: destination, redirectChain };
                }
                if (committed.kind === "error") {
                    return { ok: false, reason: "adapter-error", url: destination, error: committed.error, redirectChain };
                }
                // After hooks are observers, not part of the navigation commit.
                // Run them without holding up the successful navigation result.
                for (const hook of [...this.afterHooks]) {
                    try {
                        const observation = hook(context);
                        if (observation && typeof observation.then === "function") {
                            void Promise.resolve(observation).catch(() => { });
                        }
                    }
                    catch {
                        // Observer errors cannot undo a committed navigation.
                    }
                }
                this.emitChange();
                return { ok: true, url: destination, ...(redirectChain.length ? { redirectedFrom: [...redirectChain] } : {}) };
            }
        }
        finally {
            options.signal?.removeEventListener("abort", abortFromCaller);
            if (this.activeNavigation === controller)
                this.activeNavigation = null;
        }
    }
    /** Navigates to the previous successful internal destination, or a safe fallback. */
    async back(fallback) {
        this.assertActive();
        if (this.history.length > 1) {
            // Do not mutate the stack until navigation commits. This keeps a denied,
            // cancelled or superseded back operation from corrupting concurrent history.
            const previous = this.history[this.history.length - 2];
            if (!previous)
                return { ok: false, reason: "blocked" };
            return this.navigate(previous, { replace: true });
        }
        if (fallback)
            return this.navigate(fallback, { replace: true });
        return { ok: false, reason: "blocked" };
    }
    /** Reports whether a previous successful internal destination is available. */
    canGoBack() { this.assertActive(); return this.history.length > 1; }
    /** Returns a defensive copy of bounded navigation history. */
    getHistory() { this.assertActive(); return [...this.history]; }
    /** Returns a diagnostic snapshot without exposing stored data or credentials. */
    getSnapshot() {
        return Object.freeze({
            currentUrl: this.disposed ? this.lastKnownUrl : this.adapter ? this.safeCurrentUrl() : this.history.at(-1) ?? this.defaultRoute,
            history: Object.freeze([...this.history]),
            canGoBack: !this.disposed && this.history.length > 1,
            disposed: this.disposed,
        });
    }
    /** Reconciles a host-router location change into bounded internal history. */
    syncLocation(url) {
        this.assertActive();
        this.recordExternalLocation(url);
    }
    /** Subscribes to successful Navigo or adapter-originated location changes. */
    subscribe(listener) {
        this.assertActive();
        if (typeof listener !== "function")
            throw new TypeError("Navigation listener must be a function.");
        this.listeners.add(listener);
        let active = true;
        return () => { if (active) {
            active = false;
            this.listeners.delete(listener);
        } };
    }
    /** Clears history and removes its persisted snapshot. */
    clearHistory() {
        this.assertActive();
        this.history.length = 0;
        try {
            this.storage.removeItem(this.prefix + "history");
        }
        catch { /* optional storage */ }
        this.emitChange();
    }
    /** Aborts pending work and releases subscriptions, policies, hooks and adapter references. */
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.activeNavigation?.abort("Navigation engine disposed.");
        this.activeNavigation = null;
        try {
            this.adapterUnsubscribe?.();
        }
        catch { /* adapter cleanup is best-effort */ }
        this.adapterUnsubscribe = undefined;
        this.rules.clear();
        this.beforeHooks.clear();
        this.afterHooks.clear();
        this.listeners.clear();
        this.history.length = 0;
        this.adapter = undefined;
    }
    async evaluate(task, signal) {
        if (signal.aborted)
            return { kind: "cancelled" };
        return new Promise((resolve) => {
            let settled = false;
            const finish = (result) => {
                if (settled)
                    return;
                settled = true;
                clearTimeout(timer);
                signal.removeEventListener("abort", onAbort);
                resolve(result);
            };
            const onAbort = () => finish({ kind: "cancelled" });
            const timer = setTimeout(() => finish({ kind: "timeout" }), this.guardTimeoutMs);
            signal.addEventListener("abort", onAbort, { once: true });
            try {
                Promise.resolve(task()).then(value => finish({ kind: "value", value }), error => finish({ kind: "error", error }));
            }
            catch (error) {
                finish({ kind: "error", error });
            }
        });
    }
    /**
     * Clones a bounded JSON-safe history state and rejects credential-bearing
     * fields before passing it to browser or framework history implementations.
     */
    sanitizeNavigationState(state) {
        if (state === undefined)
            return undefined;
        const sensitiveKey = /password|passphrase|secret|token|authorization|cookie|credential|session|api[-_]?key|private[-_]?key|signing[-_]?key|^auth(?:entication)?$|^pin$|^otp$/i;
        const sensitiveValue = /(?:access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|client[_-]?secret|password|passphrase|authorization|bearer)\s*[:=]|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i;
        const visit = (value, depth) => {
            if (depth > 6)
                return false;
            if (value === null || typeof value === "boolean")
                return true;
            if (typeof value === "number")
                return Number.isFinite(value);
            if (typeof value === "string")
                return value.length <= 4096 && !sensitiveValue.test(value);
            if (Array.isArray(value))
                return value.length <= 100 && value.every(item => visit(item, depth + 1));
            if (typeof value !== "object")
                return false;
            const prototype = Object.getPrototypeOf(value);
            if (prototype !== Object.prototype && prototype !== null)
                return false;
            const entries = Object.entries(value);
            return entries.length <= 100 && entries.every(([key, item]) => key.length > 0 && key.length <= 128 &&
                !["__proto__", "prototype", "constructor"].includes(key) &&
                !sensitiveKey.test(key) && !/[\u0000-\u001f\u007f]/.test(key) &&
                visit(item, depth + 1));
        };
        try {
            if (!state || typeof state !== "object" || Array.isArray(state) || !visit(state, 0))
                return null;
            const serialized = JSON.stringify(state);
            if (!serialized || serialized.length > 16 * 1024)
                return null;
            const cloned = JSON.parse(serialized);
            return cloned && typeof cloned === "object" && !Array.isArray(cloned)
                ? cloned
                : null;
        }
        catch {
            return null;
        }
    }
    /**
     * Removes one-time credentials from URLs before storing them in session
     * history or exposing them in navigation snapshots.
     */
    sanitizeStoredUrl(target) {
        const safe = this.resolve(target);
        if (!safe)
            return null;
        try {
            const url = new URL(safe, this.origin);
            const sensitive = /(?:token|secret|password|passwd|authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|otp|one[_-]?time[_-]?code|api[_-]?key|client[_-]?secret|session|state|signature|credential|^code$|^pin$)/i;
            for (const key of [...url.searchParams.keys()]) {
                if (sensitive.test(key))
                    url.searchParams.delete(key);
            }
            if (url.hash.includes("=")) {
                const fragment = url.hash.slice(1);
                const separator = fragment.indexOf("?");
                const params = new URLSearchParams(separator >= 0 ? fragment.slice(separator + 1) : fragment);
                let changed = false;
                for (const key of [...params.keys()]) {
                    if (sensitive.test(key)) {
                        params.delete(key);
                        changed = true;
                    }
                }
                if (changed) {
                    const prefix = separator >= 0 ? fragment.slice(0, separator) : "";
                    const remaining = params.toString();
                    url.hash = prefix ? `${prefix}${remaining ? `?${remaining}` : ""}` : remaining;
                }
            }
            return url.pathname + url.search + url.hash;
        }
        catch {
            return null;
        }
    }
    safeCurrentUrl() {
        try {
            return this.adapter ? this.sanitizeStoredUrl(this.adapter.getCurrentUrl()) ?? this.defaultRoute : this.lastKnownUrl ?? this.defaultRoute;
        }
        catch {
            return this.defaultRoute;
        }
    }
    async commitNavigation(destination, options, controller) {
        const adapter = this.adapter;
        if (!adapter)
            return { kind: "error", error: new Error("Navigation adapter is unavailable.") };
        const task = this.commitTail.then(async () => {
            if (controller.signal.aborted || this.disposed || this.adapter !== adapter) {
                return { kind: "cancelled" };
            }
            const pendingUrl = this.sanitizeStoredUrl(destination) ?? destination;
            this.pendingInternalUrls.add(destination);
            this.pendingInternalUrls.add(pendingUrl);
            try {
                const outcome = await new Promise((resolve) => {
                    let settled = false;
                    const finish = (result) => {
                        if (settled)
                            return;
                        settled = true;
                        clearTimeout(timer);
                        controller.signal.removeEventListener("abort", onAbort);
                        resolve(result);
                    };
                    const onAbort = () => finish({ kind: "cancelled" });
                    const timer = setTimeout(() => {
                        finish({ kind: "timeout" });
                        controller.abort("Navigation adapter timed out.");
                    }, this.navigationTimeoutMs);
                    controller.signal.addEventListener("abort", onAbort, { once: true });
                    try {
                        Promise.resolve(adapter.navigate(destination, {
                            replace: options.replace === true,
                            state: options.state,
                            signal: controller.signal,
                            scroll: options.scroll ?? true,
                            hard: options.hard === true,
                        })).then(() => finish({ kind: "committed" }), error => finish(controller.signal.aborted || this.disposed
                            ? { kind: "cancelled" }
                            : { kind: "error", error }));
                    }
                    catch (error) {
                        finish({ kind: "error", error });
                    }
                });
                if (outcome.kind === "committed") {
                    this.pushHistory(destination, options.replace === true);
                }
                return outcome;
            }
            finally {
                this.pendingInternalUrls.delete(destination);
                this.pendingInternalUrls.delete(pendingUrl);
            }
        });
        // A hung or aborted adapter cannot permanently block later navigations:
        // commitNavigation races adapter work against abort and a hard timeout.
        this.commitTail = task.then(() => undefined, () => undefined);
        return task;
    }
    pushHistory(rawUrl, replace) {
        const url = this.sanitizeStoredUrl(rawUrl);
        if (!url)
            return;
        this.lastKnownUrl = url;
        if (replace && this.history.length)
            this.history[this.history.length - 1] = url;
        else if (this.history.at(-1) !== url)
            this.history.push(url);
        this.trimAndPersistHistory();
    }
    recordExternalLocation(rawUrl) {
        if (this.disposed || !rawUrl)
            return;
        const url = this.sanitizeStoredUrl(rawUrl);
        if (!url || this.pendingInternalUrls.has(rawUrl) || this.pendingInternalUrls.has(url))
            return;
        this.lastKnownUrl = url;
        const previousIndex = this.history.lastIndexOf(url);
        if (previousIndex >= 0)
            this.history.splice(previousIndex + 1);
        else if (this.history.at(-1) !== url)
            this.history.push(url);
        this.trimAndPersistHistory();
        this.emitChange();
    }
    trimAndPersistHistory() {
        if (this.history.length > this.maxHistoryEntries) {
            this.history.splice(0, this.history.length - this.maxHistoryEntries);
        }
        try {
            this.storage.setItem(this.prefix + "history", JSON.stringify(this.history));
        }
        catch { /* history persistence is optional and must never block navigation */ }
    }
    restoreHistory() {
        try {
            const raw = this.storage.getItem(this.prefix + "history");
            if (!raw || raw.length > 128_000)
                return;
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed))
                return;
            const safe = parsed.slice(-this.maxHistoryEntries)
                .filter((entry) => typeof entry === "string")
                .map(entry => this.sanitizeStoredUrl(entry))
                .filter((entry) => entry !== null);
            this.history.push(...safe);
        }
        catch {
            try {
                this.storage.removeItem(this.prefix + "history");
            }
            catch { /* best-effort */ }
        }
    }
    normalizeBasePath(value) {
        if (typeof value !== "string" || value.length > 512 ||
            !value.startsWith("/") || value.startsWith("//") ||
            /[\u0000-\u001f\u007f?#]/.test(value) || value.includes("\\") ||
            value.split("/").some(segment => segment === "." || segment === ".." || /%2e/i.test(segment))) {
            throw new TypeError("Navigo basePath must be a safe absolute pathname.");
        }
        const path = "/" + value.split("/").filter(Boolean).join("/");
        if (path === "/")
            return "/";
        const safe = resolveSafeUrl(path, this.origin);
        if (!safe || safe.includes("?") || safe.includes("#"))
            throw new TypeError("Navigo basePath is invalid.");
        return safe.replace(/\/$/, "");
    }
    validatePrefix(value) {
        if (typeof value !== "string" || !value.trim() || value.length > 128 ||
            /[\u0000-\u001f\u007f]/.test(value)) {
            throw new TypeError("Navigo storagePrefix must be non-empty and at most 128 characters.");
        }
        return value;
    }
    boundedInteger(value, fallback, min, max) {
        if (value === undefined)
            return fallback;
        if (!Number.isSafeInteger(value) || value < min)
            throw new RangeError("Navigo limits must be positive safe integers.");
        return Math.min(value, max);
    }
    emitChange() {
        for (const listener of [...this.listeners]) {
            try {
                listener();
            }
            catch { /* one observer cannot block others */ }
        }
    }
    assertActive() {
        if (this.disposed)
            throw new Error("Navigo engine has been disposed.");
    }
}
//# sourceMappingURL=engine.js.map