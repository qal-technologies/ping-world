import type { PreferencesPort } from "../../../../packages/contracts/src";
import { DEFAULT_PREFERENCES, normalizePreferences } from "../../../../packages/core/src/preferences";
import { mobileStorage } from "./storage";

const PREFERENCES_KEY = "preferences:v1";

/** Versioned settings repository backed by native persistent storage. */
export const mobilePreferences: PreferencesPort = {
  async load() {
    return normalizePreferences(await mobileStorage.get<unknown>(PREFERENCES_KEY));
  },
  async save(preferences) {
    await mobileStorage.set(PREFERENCES_KEY, normalizePreferences(preferences));
  },
  async reset() {
    await mobileStorage.remove(PREFERENCES_KEY);
    return normalizePreferences(DEFAULT_PREFERENCES);
  },
};
