import type { StoragePort } from "./types.js";

/** Small bounded in-memory storage for SSR, private browsing and unavailable storage APIs. */
export class MemoryStorage implements StoragePort {
  private readonly values = new Map<string, string>();
  constructor(private readonly maxEntries = 128, private readonly maxValueLength = 64_000) {}
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): boolean {
    if (!key || typeof value !== "string" || value.length > this.maxValueLength) return false;
    if (!this.values.has(key) && this.values.size >= this.maxEntries) {
      const oldest = this.values.keys().next().value as string | undefined;
      if (oldest !== undefined) this.values.delete(oldest);
    }
    this.values.set(key, value);
    return true;
  }
  removeItem(key: string): void { this.values.delete(key); }
  clear(): void { this.values.clear(); }
}

/**
 * Creates a tab-scoped storage port. It deliberately does not fall back to
 * localStorage, cookies or window.name: these can persist/share form data
 * beyond the intended tab and cookies are sent with network requests.
 */
export function createSessionStoragePort(
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  fallback: StoragePort = new MemoryStorage(),
): StoragePort {
  let selected: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null = storage ?? null;
  if (!selected && typeof window !== "undefined") {
    try {
      const candidate = window.sessionStorage;
      const probe = "__navigo_storage_probe__";
      candidate.setItem(probe, "1");
      candidate.removeItem(probe);
      selected = candidate;
    } catch { selected = null; }
  }
  if (!selected) return fallback;
  return {
    getItem(key) {
      try { return selected!.getItem(key); } catch { selected = null; return fallback.getItem(key); }
    },
    setItem(key, value) {
      try { selected!.setItem(key, value); return true; }
      catch { selected = null; return fallback.setItem(key, value); }
    },
    removeItem(key) {
      try { selected?.removeItem(key); } catch { /* best effort */ }
      fallback.removeItem(key);
    },
  };
}
