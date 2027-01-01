import type { Quiz } from "@/app/(main)/quiz";

/** Generate an opaque assessment identifier using the platform CSPRNG. */
export function generateQuizId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
    return [
      hex.slice(0, 4).join(""),
      hex.slice(4, 6).join(""),
      hex.slice(6, 8).join(""),
      hex.slice(8, 10).join(""),
      hex.slice(10, 16).join(""),
    ].join("-");
  }

  // IDs are identifiers, not access tokens. Keep legacy environments usable.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === "x" ? random : (random & 0x03) | 0x08).toString(16);
  });
}

/** Shared expiry rule for builder, list and respondent surfaces. */
export function isQuizExpired(
  quiz: Pick<Quiz, "id" | "isTemplate" | "expires_at">,
  now = Date.now(),
): boolean {
  if (quiz.isTemplate) return false;
  if (quiz.expires_at === undefined || quiz.expires_at === null || quiz.expires_at === "") {
    return false;
  }
  const expiresAt = Date.parse(quiz.expires_at);
  return !Number.isFinite(expiresAt) || expiresAt < now;
}

/** Normalize an expiry request once before it reaches storage or UI state. */
export function normalizeQuizExpiryDate(
  requestedDays: number,
  maxDays: number,
  now = Date.now(),
): string {
  if (!Number.isFinite(requestedDays) || !Number.isFinite(maxDays) || maxDays < 1) {
    throw new RangeError("Choose a valid assessment expiry period.");
  }
  const days = Math.max(1, Math.min(Math.floor(requestedDays), Math.floor(maxDays)));
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}
