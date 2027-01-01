export const MAX_ANONYMOUS_MESSAGE_LENGTH = 1000;
export const MAX_ANONYMOUS_SENDER_TAG_LENGTH = 120;

export interface AnonymousMessagePayloadInput {
  recipientId?: unknown;
  content?: unknown;
  senderTag?: unknown;
}

export interface NormalizedAnonymousMessagePayload {
  recipientId: string;
  content: string;
  senderTag: string | null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Validate and normalize the sender-facing payload before persistence. */
export function normalizeAnonymousMessagePayload(
  input: AnonymousMessagePayloadInput,
): NormalizedAnonymousMessagePayload {
  const recipientId =
    typeof input.recipientId === "string" ? input.recipientId.trim() : "";
  if (!UUID_PATTERN.test(recipientId)) {
    throw new TypeError("This inbox could not be found.");
  }

  const content =
    typeof input.content === "string"
      ? input.content.replace(/\u0000/g, "").trim()
      : "";
  if (
    content.length < 3 ||
    content.length > MAX_ANONYMOUS_MESSAGE_LENGTH
  ) {
    throw new RangeError("Messages must contain 3 to 1,000 characters.");
  }

  const senderTag =
    typeof input.senderTag === "string"
      ? input.senderTag
          .replace(/[\u0000-\u001f\u007f]/g, "")
          .trim()
          .slice(0, MAX_ANONYMOUS_SENDER_TAG_LENGTH) || null
      : null;

  return { recipientId, content, senderTag };
}
