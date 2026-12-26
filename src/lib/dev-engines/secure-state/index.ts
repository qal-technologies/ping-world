import { decryptText, encryptText } from "../../../../packages/platform-web/src/secureEncryption";

export interface StateOptions {
  category?: string;
  oneTimeRead?: boolean;
  ttlMs?: number;
}

interface StoredStateRecord {
  encryptedPayload: string;
  category: string;
  oneTimeRead: boolean;
  expiresAt: number | null;
}

/**
 * Ephemeral encrypted in-memory state.
 * This is not persistent storage, secure hardware storage or a replacement for
 * server-side authorization. All reads/writes require Web Crypto and fail closed.
 */
export class SecureStateManager {
  private static instance: SecureStateManager;
  private readonly store = new Map<string, StoredStateRecord>();

  public static getInstance(): SecureStateManager {
    if (!SecureStateManager.instance) SecureStateManager.instance = new SecureStateManager();
    return SecureStateManager.instance;
  }

  public async setSecretState(
    key: string,
    data: unknown,
    secretKey: string,
    options: StateOptions = {},
  ): Promise<boolean> {
    if (!key || !secretKey || (options.ttlMs !== undefined && (!Number.isFinite(options.ttlMs) || options.ttlMs <= 0))) {
      return false;
    }
    try {
      const serialized = JSON.stringify(data);
      if (serialized === undefined) return false;
      const encryptedPayload = await encryptText(serialized, secretKey);
      this.store.set(key, {
        encryptedPayload,
        category: options.category || "default",
        oneTimeRead: options.oneTimeRead === true,
        expiresAt: options.ttlMs ? Date.now() + options.ttlMs : null,
      });
      return true;
    } catch {
      return false;
    }
  }

  public async getSecretState<T = unknown>(key: string, secretKey: string): Promise<T | null> {
    const record = this.store.get(key);
    if (!record) return null;
    if (record.expiresAt !== null && Date.now() >= record.expiresAt) {
      this.store.delete(key);
      return null;
    }
    try {
      const plaintext = await decryptText(record.encryptedPayload, secretKey);
      const data = JSON.parse(plaintext) as T;
      if (record.oneTimeRead) this.store.delete(key);
      return data;
    } catch {
      return null;
    }
  }

  public remove(key: string): boolean {
    return this.store.delete(key);
  }

  public clearCategory(category: string): number {
    let count = 0;
    for (const [key, record] of this.store.entries()) {
      if (record.category === category) {
        this.store.delete(key);
        count++;
      }
    }
    return count;
  }

  public hasKey(key: string): boolean {
    const record = this.store.get(key);
    if (!record) return false;
    if (record.expiresAt !== null && Date.now() >= record.expiresAt) {
      this.store.delete(key);
      return false;
    }
    return true;
  }
}
