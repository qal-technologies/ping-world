import type { RandomBytesProvider } from "../../core/src/secureRandom.js";

/** Browser/WebView cryptographically secure random bytes. Never falls back to Math.random. */
export const getBrowserRandomBytes: RandomBytesProvider = (length) => {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure random generation is unavailable in this browser.");
  }
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
};
