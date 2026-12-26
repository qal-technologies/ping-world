export interface SessionPayload {
  userId: string;
  role?: string;
  sessionId: string;
  createdAt: number;
  expiresAt: number;
  [key: string]: unknown;
}

export interface SessionVerificationResult {
  valid: boolean;
  expired: boolean;
  payload: SessionPayload | null;
  error?: string;
}

const MAX_TOKEN_LENGTH = 16 * 1024;
const MAX_SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid token encoding.");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function cryptoProvider(): Crypto {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error("Web Crypto is required for session token operations.");
  }
  return globalThis.crypto;
}

export class SessionEngine {
  public async createSessionToken(
    payload: Partial<SessionPayload> & { userId: string },
    secret: string,
    expiresInMs = 86_400_000,
  ): Promise<string> {
    if (!payload.userId || typeof payload.userId !== "string") {
      throw new Error("A valid user ID is required.");
    }
    if (new TextEncoder().encode(secret).byteLength < 32) {
      throw new Error("Session signing secrets must contain at least 32 UTF-8 bytes.");
    }
    if (!Number.isFinite(expiresInMs) || expiresInMs <= 0 || expiresInMs > MAX_SESSION_LIFETIME_MS) {
      throw new RangeError("Session lifetime is outside the supported range.");
    }

    const provider = cryptoProvider();
    const now = Date.now();
    const sessionId = payload.sessionId || toBase64Url(provider.getRandomValues(new Uint8Array(18)));
    const fullPayload: SessionPayload = {
      ...payload,
      userId: payload.userId,
      sessionId,
      role: payload.role || "user",
      createdAt: now,
      expiresAt: now + expiresInMs,
    };
    const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
    const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)));
    const signingInput = `${header}.${encodedPayload}`;
    const signingKey = await provider.subtle.importKey(
      "raw",
      toArrayBuffer(new TextEncoder().encode(secret)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = await provider.subtle.sign("HMAC", signingKey, toArrayBuffer(new TextEncoder().encode(signingInput)));
    return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
  }

  /** Synchronous signing is intentionally unsupported: it cannot provide secure HMAC in this runtime. */
  public createSessionTokenSync(
    _payload: Partial<SessionPayload> & { userId: string },
    _secret: string,
    _expiresInMs = 86_400_000,
  ): string {
    throw new Error("Synchronous session signing is disabled. Use createSessionToken().");
  }

  public async verifySessionToken(token: string, secret: string): Promise<SessionVerificationResult> {
    const invalid = (error: string): SessionVerificationResult => ({
      valid: false,
      expired: false,
      payload: null,
      error,
    });
    if (!token || typeof token !== "string" || token.length > MAX_TOKEN_LENGTH) {
      return invalid("Invalid token.");
    }
    if (new TextEncoder().encode(secret).byteLength < 32) {
      return invalid("Invalid session signing configuration.");
    }

    try {
      const parts = token.split(".");
      if (parts.length !== 3) return invalid("Invalid token structure.");
      const [encodedHeader, encodedPayload, encodedSignature] = parts;
      const header = JSON.parse(new TextDecoder().decode(fromBase64Url(encodedHeader))) as Record<string, unknown>;
      if (header.alg !== "HS256" || header.typ !== "JWT") return invalid("Unsupported token algorithm.");

      const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(encodedPayload))) as SessionPayload;
      if (
        !payload ||
        typeof payload.userId !== "string" ||
        !payload.userId ||
        typeof payload.sessionId !== "string" ||
        !Number.isFinite(payload.createdAt) ||
        !Number.isFinite(payload.expiresAt)
      ) {
        return invalid("Invalid token claims.");
      }

      const signature = fromBase64Url(encodedSignature);
      if (signature.length !== 32) return invalid("Invalid token signature.");
      const provider = cryptoProvider();
      const signingKey = await provider.subtle.importKey(
        "raw",
        toArrayBuffer(new TextEncoder().encode(secret)),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"],
      );
      const verified = await provider.subtle.verify(
        "HMAC",
        signingKey,
        toArrayBuffer(signature),
        toArrayBuffer(new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`)),
      );
      if (!verified) return invalid("Signature mismatch.");

      const expired = Date.now() >= payload.expiresAt;
      return {
        valid: !expired,
        expired,
        payload,
        error: expired ? "Session expired." : undefined,
      };
    } catch {
      return invalid("Token verification failed.");
    }
  }

  /** Synchronous verification is intentionally disabled rather than using a weak hash fallback. */
  public verifySessionTokenSync(_token: string, _secret: string): SessionVerificationResult {
    return {
      valid: false,
      expired: false,
      payload: null,
      error: "Synchronous session verification is disabled. Use verifySessionToken().",
    };
  }

  public async rotateSessionToken(
    token: string,
    secret: string,
    extensionMs = 86_400_000,
  ): Promise<string> {
    const verified = await this.verifySessionToken(token, secret);
    if (!verified.valid || !verified.payload) throw new Error("Cannot rotate an invalid or expired session token.");
    return this.createSessionToken(verified.payload, secret, extensionMs);
  }

  public rotateSessionTokenSync(_token: string, _secret: string, _extensionMs = 86_400_000): string {
    throw new Error("Synchronous session rotation is disabled. Use rotateSessionToken().");
  }

  public async compareSessions(token1: string, token2: string, secret: string): Promise<boolean> {
    const [first, second] = await Promise.all([
      this.verifySessionToken(token1, secret),
      this.verifySessionToken(token2, secret),
    ]);
    return Boolean(
      first.valid &&
      second.valid &&
      first.payload &&
      second.payload &&
      first.payload.sessionId === second.payload.sessionId &&
      first.payload.userId === second.payload.userId,
    );
  }
}
