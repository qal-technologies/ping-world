import type { StoragePort } from "../../contracts/src/files.js";
import { PLATFORM_IDENTITY } from "../../config/src/index.js";

const DEFAULT_PREFIX = PLATFORM_IDENTITY.desktop.storageNamespace;

/** Browser/WebView storage adapter for non-secret preferences and lightweight state. */
export function createBrowserStoragePort(prefix = DEFAULT_PREFIX): StoragePort {
  const keyFor = (key: string) => `${prefix}${key}`;

  return {
    async get<T>(key: string): Promise<T | null> {
      try {
        if (typeof window === "undefined") return null;
        const raw = window.localStorage.getItem(keyFor(key));
        if (raw === null) return null;
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },
    async set<T>(key: string, value: T): Promise<void> {
      if (typeof window === "undefined") throw new Error("Persistent browser storage is unavailable.");
      let serialized: string;
      try {
        serialized = JSON.stringify(value);
      } catch {
        throw new Error("The supplied value cannot be serialized for storage.");
      }
      if (serialized === undefined) throw new Error("The supplied value cannot be serialized for storage.");
      try {
        window.localStorage.setItem(keyFor(key), serialized);
      } catch {
        throw new Error("Browser storage is unavailable or has insufficient space.");
      }
    },
    async remove(key: string): Promise<void> {
      if (typeof window === "undefined") return;
      try { window.localStorage.removeItem(keyFor(key)); } catch {
        throw new Error("Browser storage could not remove the requested item.");
      }
    },
  };
}
