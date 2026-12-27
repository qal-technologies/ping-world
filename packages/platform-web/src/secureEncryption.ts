import { generateSecureRandomString } from "../../core/src/secureRandom.js";
import { getBrowserRandomBytes } from "./random.js";

const FORMAT = "pingworld-encrypted";
const VERSION = 1;
const KDF_ITERATIONS = 600_000;
const MAX_TEXT_BYTES = 1_000_000;
const MAX_PAYLOAD_CHARS = 2_000_000;
const AAD = new TextEncoder().encode("pingworld-encryption-v1");

interface EncryptedPayload {
  format: typeof FORMAT;
  version: typeof VERSION;
  cipher: "AES-256-GCM";
  kdf: "PBKDF2-SHA-256";
  iterations: typeof KDF_ITERATIONS;
  salt: string;
  iv: string;
  data: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid encrypted payload.");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function randomBytes(length: number): Uint8Array {
  return getBrowserRandomBytes(length);
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto is unavailable. Open Ping World in a secure browser context.");
  }
  const material = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(new TextEncoder().encode(password)),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: toArrayBuffer(salt), iterations: KDF_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function parsePayload(input: string): EncryptedPayload {
  const normalized = input.trim().replace(/^PWENC1\./, "");
  if (!normalized || normalized.length > MAX_PAYLOAD_CHARS) {
    throw new Error("The encrypted payload is empty or too large.");
  }
  const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(normalized))) as Partial<EncryptedPayload>;
  if (
    parsed.format !== FORMAT ||
    parsed.version !== VERSION ||
    parsed.cipher !== "AES-256-GCM" ||
    parsed.kdf !== "PBKDF2-SHA-256" ||
    parsed.iterations !== KDF_ITERATIONS ||
    typeof parsed.salt !== "string" ||
    typeof parsed.iv !== "string" ||
    typeof parsed.data !== "string"
  ) {
    throw new Error("This payload format is not supported.");
  }
  const salt = fromBase64Url(parsed.salt);
  const iv = fromBase64Url(parsed.iv);
  const data = fromBase64Url(parsed.data);
  if (salt.length !== 16 || iv.length !== 12 || data.length < 16 || data.length > MAX_TEXT_BYTES + 32) {
    throw new Error("The encrypted payload is malformed.");
  }
  return parsed as EncryptedPayload;
}

/** Password-based AES-256-GCM encryption with authenticated metadata and a fresh salt/IV. */
export async function encryptText(plainText: string, password: string): Promise<string> {
  if (password.length < 12) throw new Error("Use a passphrase with at least 12 characters.");
  const plaintext = new TextEncoder().encode(plainText);
  if (plaintext.byteLength > MAX_TEXT_BYTES) throw new Error("Text is too large to encrypt in this workspace.");
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveAesKey(password, salt);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), additionalData: toArrayBuffer(AAD), tagLength: 128 },
    key,
    toArrayBuffer(plaintext),
  );
  const payload: EncryptedPayload = {
    format: FORMAT,
    version: VERSION,
    cipher: "AES-256-GCM",
    kdf: "PBKDF2-SHA-256",
    iterations: KDF_ITERATIONS,
    salt: toBase64Url(salt),
    iv: toBase64Url(iv),
    data: toBase64Url(new Uint8Array(encrypted)),
  };
  return `PWENC1.${toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))}`;
}

/** Decrypt and authenticate a Ping World PWENC1 payload. */
export async function decryptText(input: string, password: string): Promise<string> {
  if (!password) throw new Error("A passphrase is required.");
  const payload = parsePayload(input);
  const salt = fromBase64Url(payload.salt);
  const iv = fromBase64Url(payload.iv);
  const encrypted = fromBase64Url(payload.data);
  const key = await deriveAesKey(password, salt);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), additionalData: toArrayBuffer(AAD), tagLength: 128 },
    key,
    toArrayBuffer(encrypted),
  );
  return new TextDecoder("utf-8", { fatal: true }).decode(plaintext);
}

/** Generate a passphrase with a CSPRNG and unbiased alphabet sampling. */
export function generateSecurePassphrase(length = 24): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-_";
  return generateSecureRandomString(length, alphabet, getBrowserRandomBytes);
}
