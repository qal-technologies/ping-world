/** Server-side provider configuration. Keep credentials in environment variables only. */
export const AI_CONFIG = {
  provider: "google-gemini",
  model: "gemini-3.8-flash",
  requestTimeoutMs: 20_000,
  maxRequestBytes: 64 * 1024,
  maxInputChars: 12_000,
  maxOutputChars: 20_000,
} as const;
