import type { PreferencesPort } from "../../contracts/src/index.js";
import type { StoragePort } from "../../contracts/src/files.js";
import { DEFAULT_PREFERENCES, normalizePreferences } from "../../core/src/preferences.js";
import { createBrowserStoragePort } from "./storage.js";

const PREFERENCES_KEY = "preferences:v1";

/** Versioned settings adapter backed by browser/WebView local storage. */
export function createBrowserPreferencesPort(
  storage: StoragePort = createBrowserStoragePort(),
): PreferencesPort {
  return {
    async load() {
      return normalizePreferences(await storage.get<unknown>(PREFERENCES_KEY));
    },
    async save(preferences) {
      await storage.set(PREFERENCES_KEY, normalizePreferences(preferences));
    },
    async reset() {
      await storage.remove(PREFERENCES_KEY);
      return normalizePreferences(DEFAULT_PREFERENCES);
    },
  };
}
