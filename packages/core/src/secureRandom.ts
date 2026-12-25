export type RandomBytesProvider = (length: number) => Uint8Array;

/**
 * Build a uniformly sampled string from a bounded alphabet.
 * The provider must supply cryptographically secure bytes from the active platform.
 */
export function generateSecureRandomString(
  length: number,
  alphabet: string,
  getRandomBytes: RandomBytesProvider,
): string {
  if (!Number.isInteger(length) || length < 1 || length > 4096) {
    throw new RangeError("Requested random string length is outside the supported range.");
  }
  if (typeof alphabet !== "string" || alphabet.length < 2 || alphabet.length > 256) {
    throw new RangeError("The random alphabet must contain between 2 and 256 characters.");
  }
  if (typeof getRandomBytes !== "function") {
    throw new TypeError("A secure random-byte provider is required.");
  }

  const acceptanceLimit = 256 - (256 % alphabet.length);
  let result = "";

  while (result.length < length) {
    const remaining = length - result.length;
    const bytes = getRandomBytes(Math.max(16, remaining * 2));
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
      throw new TypeError("The random-byte provider returned invalid data.");
    }
    for (const byte of bytes) {
      if (byte >= acceptanceLimit) continue;
      result += alphabet[byte % alphabet.length];
      if (result.length === length) break;
    }
  }

  return result;
}
