import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StoragePort } from "../../../../packages/contracts/src/files";
import { PLATFORM_IDENTITY } from "../../../../packages/config/src";

const PREFIX = PLATFORM_IDENTITY.mobile.storageNamespace;

/** AsyncStorage adapter for preferences and lightweight non-secret app state. */
export const mobileStorage: StoragePort = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = await AsyncStorage.getItem(`${PREFIX}${key}`);
      return raw === null ? null : JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  async set<T>(key: string, value: T): Promise<void> {
    let serialized: string;
    try {
      serialized = JSON.stringify(value);
    } catch {
      throw new Error("The supplied value cannot be serialized for storage.");
    }
    if (serialized === undefined) throw new Error("The supplied value cannot be serialized for storage.");
    try {
      await AsyncStorage.setItem(`${PREFIX}${key}`, serialized);
    } catch {
      throw new Error("Mobile storage is unavailable or has insufficient space.");
    }
  },
  async remove(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(`${PREFIX}${key}`);
    } catch {
      throw new Error("Mobile storage could not remove the requested item.");
    }
  },
};
