import { generateSecureRandomString } from "../../../../packages/core/src/secureRandom";
import { getBrowserRandomBytes } from "../../../../packages/platform-web/src/random";

export interface PasswordStrengthReport {
  score: number;
  rating: "very_weak" | "weak" | "fair" | "strong" | "very_strong";
  entropyBits: number;
  timeToCrackSeconds?: number;
  checks: {
    length: boolean;
    uppercase: boolean;
    lowercase: boolean;
    number: boolean;
    specialChar: boolean;
    noCommonWords: boolean;
  };
  feedback: string[];
}

const HASH_ITERATIONS = 600_000;
const HASH_PREFIX = "pwhash:v1";

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid password hash.");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomIndex(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 256) {
    throw new RangeError("Invalid random selection range.");
  }
  const limit = 256 - (256 % maxExclusive);
  while (true) {
    const byte = getBrowserRandomBytes(1)[0];
    if (byte < limit) return byte % maxExclusive;
  }
}

export class PasswordUtilityEngine {
  /** Passwords are opaque secrets: preserve every character, including spaces. */
  public trimAndSanitize(password: string): string {
    return typeof password === "string" ? password : "";
  }

  public evaluate(password: string): PasswordStrengthReport {
    const clean = this.trimAndSanitize(password);
    const feedback: string[] = [];
    const checks = {
      length: clean.length >= 12,
      uppercase: /[A-Z]/.test(clean),
      lowercase: /[a-z]/.test(clean),
      number: /[0-9]/.test(clean),
      specialChar: /[^A-Za-z0-9]/.test(clean),
      noCommonWords: !/^(password|123456|123456789|qwerty|admin|letmein|welcome|iloveyou)$/i.test(clean),
    };

    if (!checks.length) feedback.push("Use at least 12 characters; longer passphrases are preferable.");
    if (!checks.uppercase) feedback.push("Consider adding uppercase characters.");
    if (!checks.lowercase) feedback.push("Consider adding lowercase characters.");
    if (!checks.number) feedback.push("Consider adding numbers.");
    if (!checks.specialChar) feedback.push("Consider adding symbols.");
    if (!checks.noCommonWords) feedback.push("This is a commonly used password.");

    let poolSize = 0;
    if (checks.lowercase) poolSize += 26;
    if (checks.uppercase) poolSize += 26;
    if (checks.number) poolSize += 10;
    if (checks.specialChar) poolSize += 32;
    const entropyBits = poolSize > 0 ? Math.round(clean.length * Math.log2(poolSize)) : 0;
    const score = checks.noCommonWords ? Math.min(100, Math.round((entropyBits / 80) * 100)) : 0;

    let rating: PasswordStrengthReport["rating"] = "very_weak";
    if (score >= 85) rating = "very_strong";
    else if (score >= 65) rating = "strong";
    else if (score >= 45) rating = "fair";
    else if (score >= 25) rating = "weak";

    // This is a rough estimate, not a promise about real-world cracking time.
    const timeToCrackSeconds = Math.pow(2, Math.min(entropyBits, 1024)) / (100 * 1e9);
    return { score, rating, entropyBits, timeToCrackSeconds, checks, feedback };
  }

  /** PBKDF2-HMAC-SHA-256 password hash with a random per-password salt. */
  public async hash(password: string): Promise<string> {
    if (!globalThis.crypto?.subtle) throw new Error("Web Crypto is required for password hashing.");
    const salt = getBrowserRandomBytes(16);
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const derived = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: HASH_ITERATIONS, hash: "SHA-256" },
      material,
      256,
    );
    return `${HASH_PREFIX}:${HASH_ITERATIONS}:${encodeBase64Url(salt)}:${encodeBase64Url(new Uint8Array(derived))}`;
  }

  /** Verify only this versioned PBKDF2 format. Plain-text and weak hashes are rejected. */
  public async compare(password: string, encodedHash: string): Promise<boolean> {
    if (!globalThis.crypto?.subtle) throw new Error("Web Crypto is required for password verification.");
    const parts = encodedHash.split(":");
    if (parts.length !== 5 || parts[0] !== "pwhash" || parts[1] !== "v1") return false;
    const iterations = Number(parts[2]);
    if (iterations !== HASH_ITERATIONS) return false;

    try {
      const salt = decodeBase64Url(parts[3]);
      const expected = decodeBase64Url(parts[4]);
      if (salt.length !== 16 || expected.length !== 32) return false;
      const material = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(password),
        "PBKDF2",
        false,
        ["deriveBits"],
      );
      const actual = new Uint8Array(await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
        material,
        256,
      ));
      let difference = actual.length ^ expected.length;
      for (let index = 0; index < Math.min(actual.length, expected.length); index++) {
        difference |= actual[index] ^ expected[index];
      }
      return difference === 0;
    } catch {
      return false;
    }
  }

  /** Generate a password with CSPRNG bytes, required character classes and unbiased shuffling. */
  public generate(length = 16, requireAll = true): string {
    if (!Number.isInteger(length) || length < 4 || length > 128) {
      throw new RangeError("Password length must be between 4 and 128 characters.");
    }
    const lowers = "abcdefghijklmnopqrstuvwxyz";
    const uppers = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const numbers = "0123456789";
    const symbols = "!@#$%^&*()_+-=[]{}|;:,.<>?";
    const groups = [lowers, uppers, numbers, symbols];
    const alphabet = requireAll ? groups.join("") : lowers + uppers + numbers + symbols;
    const result: string[] = [];

    if (requireAll) {
      for (const group of groups) result.push(generateSecureRandomString(1, group, getBrowserRandomBytes));
    }
    const remaining = length - result.length;
    if (remaining > 0) {
      result.push(...generateSecureRandomString(remaining, alphabet, getBrowserRandomBytes));
    }

    for (let index = result.length - 1; index > 0; index--) {
      const swapIndex = randomIndex(index + 1);
      [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
    }
    return result.join("");
  }
}
