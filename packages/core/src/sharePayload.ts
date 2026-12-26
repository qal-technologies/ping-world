export type ShareContentKind = "url" | "email" | "phone" | "file" | "text";

export interface DetectedSharePayload {
  kind: ShareContentKind;
  value: string;
  /** Null for local-only blob/data references that cannot be opened by another device. */
  qrValue: string | null;
}

const MAX_QR_PAYLOAD_BYTES = 1_800;
const FILE_EXTENSION = /\.(?:pdf|docx?|xlsx?|pptx?|csv|txt|md|rtf|odt|ods|odp|epub|zip|7z|rar|png|jpe?g|gif|webp|svg|mp3|wav|m4a|mp4|mov|webm)(?:[?#].*)?$/i;

/** Detect common share payloads without modifying the content being copied. */
export function detectSharePayload(input: string): DetectedSharePayload {
  const value = input.trim();
  if (!value) throw new TypeError("There is nothing to share.");
  const qrSafe = (candidate: string): string | null =>
    new TextEncoder().encode(candidate).length <= MAX_QR_PAYLOAD_BYTES
      ? candidate
      : null;

  const isLocalPath = /^[A-Za-z]:/.test(value) || value.startsWith("\\\\") || value.startsWith("/");
  if (/^(?:blob:|data:|file:)/i.test(value) || isLocalPath) {
    return { kind: "file", value, qrValue: null };
  }

  if (/^https?:\/\//i.test(value)) {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new TypeError("Enter a valid web link.");
    }
    if (!parsed.hostname) throw new TypeError("Enter a valid web link.");
    const isFile = FILE_EXTENSION.test(parsed.pathname);
    return { kind: isFile ? "file" : "url", value: parsed.toString(), qrValue: qrSafe(parsed.toString()) };
  }

  if (/^mailto:/i.test(value)) {
    return { kind: "email", value, qrValue: qrSafe(value) };
  }
  if (/^tel:/i.test(value)) {
    return { kind: "phone", value, qrValue: qrSafe(value) };
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { kind: "email", value, qrValue: qrSafe(value) };
  }
  if (/^(?:\+?[\d\s().-]){7,}$/.test(value) && /\d/.test(value)) {
    return { kind: "phone", value, qrValue: qrSafe(value) };
  }
  if (FILE_EXTENSION.test(value)) {
    return { kind: "file", value, qrValue: null };
  }

  return { kind: "text", value: input, qrValue: qrSafe(input) };
}

/** Returns a short human-readable label for share UI. */
export function getShareContentLabel(kind: ShareContentKind): string {
  switch (kind) {
    case "url": return "Link";
    case "email": return "Email address";
    case "phone": return "Phone number";
    case "file": return "File reference";
    default: return "Text";
  }
}
