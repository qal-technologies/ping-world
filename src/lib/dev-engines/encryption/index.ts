import { decryptText, encryptText } from "../../../../packages/platform-web/src/secureEncryption";

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export interface EncryptionResult {
  encrypted: string;
  algorithm: "aes-gcm";
}

/** Secure encryption wrapper. Unsupported or unavailable crypto fails closed. */
export type EncryptionAlgorithm = "aes-gcm";

export class EncryptionEngine {
  public async encrypt(
    data: unknown,
    key: string,
    algorithm: EncryptionAlgorithm = "aes-gcm",
  ): Promise<EncryptionResult> {
    if (algorithm !== "aes-gcm") throw new Error("Only authenticated AES-256-GCM is supported.");
    const textData = typeof data === "string" ? data : JSON.stringify(data);
    if (textData === undefined) throw new Error("The supplied value cannot be serialized.");
    return {
      encrypted: await encryptText(textData, key),
      algorithm: "aes-gcm",
    };
  }

  public async decrypt(
    encryptedData: string,
    key: string,
    algorithm: EncryptionAlgorithm = "aes-gcm",
  ): Promise<string> {
    if (algorithm !== "aes-gcm") throw new Error("Only authenticated AES-256-GCM is supported.");
    return decryptText(encryptedData, key);
  }

  /** Non-cryptographic checksum only. Never use for passwords, tokens or signatures. */
  public hash(data: string, salt = ""): string {
    const combined = data + salt;
    let hashVal = 5381;
    for (let index = 0; index < combined.length; index++) {
      hashVal = (hashVal * 33) ^ combined.charCodeAt(index);
    }
    return (hashVal >>> 0).toString(16).padStart(8, "0");
  }

  /** Legacy checksum comparison retained for non-security compatibility only. */
  public verify(data: string, hashStr: string, salt = ""): boolean {
    return this.hash(data, salt) === hashStr;
  }

  public async hmacSign(data: string, key: string): Promise<string> {
    const cryptoProvider = globalThis.crypto;
    if (!cryptoProvider?.subtle) throw new Error("Web Crypto HMAC is unavailable.");
    const cryptoKey = await cryptoProvider.subtle.importKey(
      "raw",
      toArrayBuffer(new TextEncoder().encode(key)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = await cryptoProvider.subtle.sign(
      "HMAC",
      cryptoKey,
      toArrayBuffer(new TextEncoder().encode(data)),
    );
    return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  public async hmacVerify(data: string, key: string, signature: string): Promise<boolean> {
    const cryptoProvider = globalThis.crypto;
    if (!cryptoProvider?.subtle || !/^(?:[a-f0-9]{2}){32}$/i.test(signature)) {
      return false;
    }
    const cryptoKey = await cryptoProvider.subtle.importKey(
      "raw",
      new TextEncoder().encode(key),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const bytes = Uint8Array.from(signature.match(/.{2}/g) || [], (part) => Number.parseInt(part, 16));
    return cryptoProvider.subtle.verify("HMAC", cryptoKey, toArrayBuffer(bytes), toArrayBuffer(new TextEncoder().encode(data)));
  }
}
