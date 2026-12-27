import type { StoragePort } from "./types.js";
/**
 * Small LRU-bounded in-memory storage for SSR, private browsing and blocked
 * browser storage. Values are intentionally ephemeral and never sent to a server.
 */
export declare class MemoryStorage implements StoragePort {
    private readonly maxEntries;
    private readonly maxValueLength;
    private readonly values;
    constructor(maxEntries?: number, maxValueLength?: number);
    /** Returns a stored value, or null when absent. */
    getItem(key: string): string | null;
    /** Stores a bounded value and evicts the least-recently-used entry if necessary. */
    setItem(key: string, value: string): boolean;
    /** Removes a stored value. */
    removeItem(key: string): void;
    /** Clears every stored value. */
    clear(): void;
    /** Returns the number of currently stored entries. */
    get size(): number;
}
/**
 * Creates a tab-scoped storage port. It deliberately avoids localStorage,
 * cookies and window.name because those stores can expose form data to longer
 * sessions, other tabs or HTTP requests. Any storage exception permanently
 * downgrades this adapter instance to the supplied bounded memory fallback.
 */
export declare function createSessionStoragePort(storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">, fallback?: StoragePort): StoragePort;
//# sourceMappingURL=storage.d.ts.map