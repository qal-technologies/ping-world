/**
 * Small LRU-bounded in-memory storage for SSR, private browsing and blocked
 * browser storage. Values are intentionally ephemeral and never sent to a server.
 */
export class MemoryStorage {
    maxEntries;
    maxValueLength;
    values = new Map();
    constructor(maxEntries = 128, maxValueLength = 64_000) {
        this.maxEntries = maxEntries;
        this.maxValueLength = maxValueLength;
        if (!Number.isSafeInteger(maxEntries) || maxEntries < 1 || maxEntries > 10_000) {
            throw new RangeError("MemoryStorage maxEntries must be between 1 and 10000.");
        }
        if (!Number.isSafeInteger(maxValueLength) || maxValueLength < 1 || maxValueLength > 1_000_000) {
            throw new RangeError("MemoryStorage maxValueLength must be between 1 and 1000000.");
        }
    }
    /** Returns a stored value, or null when absent. */
    getItem(key) {
        const value = this.values.get(key);
        if (value === undefined)
            return null;
        this.values.delete(key);
        this.values.set(key, value);
        return value;
    }
    /** Stores a bounded value and evicts the least-recently-used entry if necessary. */
    setItem(key, value) {
        if (typeof key !== "string" || !key || key.length > 512 ||
            typeof value !== "string" || value.length > this.maxValueLength)
            return false;
        this.values.delete(key);
        if (this.values.size >= this.maxEntries) {
            const oldest = this.values.keys().next().value;
            if (oldest !== undefined)
                this.values.delete(oldest);
        }
        this.values.set(key, value);
        return true;
    }
    /** Removes a stored value. */
    removeItem(key) {
        this.values.delete(key);
    }
    /** Clears every stored value. */
    clear() {
        this.values.clear();
    }
    /** Returns the number of currently stored entries. */
    get size() {
        return this.values.size;
    }
}
/**
 * Creates a tab-scoped storage port. It deliberately avoids localStorage,
 * cookies and window.name because those stores can expose form data to longer
 * sessions, other tabs or HTTP requests. Any storage exception permanently
 * downgrades this adapter instance to the supplied bounded memory fallback.
 */
export function createSessionStoragePort(storage, fallback = new MemoryStorage()) {
    let selected = storage ?? null;
    if (!selected && typeof window !== "undefined") {
        try {
            const candidate = window.sessionStorage;
            const probe = "__navigo_storage_probe__";
            candidate.setItem(probe, "1");
            candidate.removeItem(probe);
            selected = candidate;
        }
        catch {
            selected = null;
        }
    }
    const useFallback = () => { selected = null; };
    return {
        /** Reads session storage or safely falls back to memory. */
        getItem(key) {
            if (selected) {
                try {
                    return selected.getItem(key);
                }
                catch {
                    useFallback();
                }
            }
            try {
                return fallback.getItem(key);
            }
            catch {
                return null;
            }
        },
        /** Writes to exactly one active storage tier. */
        setItem(key, value) {
            if (selected) {
                try {
                    selected.setItem(key, value);
                    return true;
                }
                catch {
                    useFallback();
                }
            }
            try {
                return fallback.setItem(key, value);
            }
            catch {
                return false;
            }
        },
        /** Removes from the active tier and fallback to prevent stale fallback values. */
        removeItem(key) {
            if (selected) {
                try {
                    selected.removeItem(key);
                }
                catch {
                    useFallback();
                }
            }
            try {
                fallback.removeItem(key);
            }
            catch { /* best-effort cleanup */ }
        },
    };
}
//# sourceMappingURL=storage.js.map