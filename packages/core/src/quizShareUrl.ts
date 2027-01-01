/**
 * Normalize legacy quiz custom-link values into a safe route slug.
 *
 * Old cached/API records may contain a structured object instead of a string.
 * Never coerce an arbitrary object with String(), which produces "[object Object]".
 */
export function normalizeQuizCustomUrl(
  value: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet(),
): string | undefined {
  if (depth > 3 || value === null || value === undefined) return undefined;

  if (typeof value === "string") {
    const normalized = value.trim();
    if (
      !normalized ||
      normalized === "undefined" ||
      normalized === "null" ||
      normalized.length > 256 ||
      /^\[object\s+object\]$/i.test(normalized) ||
      /[\u0000-\u001f\u007f/\\]/.test(normalized)
    ) return undefined;
    return normalized;
  }

  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : undefined;
  }

  if (typeof value !== "object" || Array.isArray(value) || seen.has(value)) {
    return undefined;
  }

  seen.add(value);
  const record = value as Record<string, unknown>;
  for (const key of ["slug", "customUrl", "custom_url", "custom_id", "customId", "id", "value", "key", "data", "result", "record", "payload"]) {
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (!descriptor || !("value" in descriptor)) continue;
    const normalized = normalizeQuizCustomUrl(descriptor.value, depth + 1, seen);
    if (normalized) return normalized;
  }
  return undefined;
}
