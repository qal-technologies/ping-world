import { generateSecureRandomString, type RandomBytesProvider } from "./secureRandom.js";

function normalizePasswordCharacterSets(selectedCharacterSets: readonly string[]) {
  if (!Array.isArray(selectedCharacterSets)) {
    throw new TypeError("Character sets must be provided as an array.");
  }
  const groups = selectedCharacterSets
    .filter((group) => typeof group === "string" && group.length > 0)
    .map((group) => [...new Set(group)].join(""));
  if (groups.length === 0) throw new Error("Select at least one character set.");

  const alphabet = [...new Set(groups.join(""))].join("");
  if (alphabet.length < 2 || alphabet.length > 256) {
    throw new RangeError("The selected character sets are invalid.");
  }
  return { groups, alphabet };
}

/**
 * Estimate the character-selection entropy before the final shuffle.
 * This is a conservative estimate based on one required character per set.
 */
export function estimateSecurePasswordEntropy(
  length: number,
  selectedCharacterSets: readonly string[],
): number {
  if (!Number.isInteger(length) || length < 1 || length > 4096) {
    throw new RangeError("Password length is outside the supported range.");
  }
  const { groups, alphabet } = normalizePasswordCharacterSets(selectedCharacterSets);
  if (groups.length > length) {
    throw new RangeError("Password length is too short for the selected character sets.");
  }

  const requiredEntropy = groups.reduce((total, group) => total + Math.log2(group.length), 0);
  const remainingEntropy = (length - groups.length) * Math.log2(alphabet.length);
  return requiredEntropy + remainingEntropy;
}

/** Generate passwords from selected character sets without modulo or shuffle bias. */
export function generateSecurePassword(
  length: number,
  selectedCharacterSets: readonly string[],
  getRandomBytes: RandomBytesProvider,
): string {
  if (!Number.isInteger(length) || length < 1 || length > 4096) {
    throw new RangeError("Password length is outside the supported range.");
  }
  const { groups, alphabet } = normalizePasswordCharacterSets(selectedCharacterSets);
  if (groups.length > length) {
    throw new RangeError("Password length is too short for the selected character sets.");
  }

  const characters = groups.map((group) => generateSecureRandomString(1, group, getRandomBytes));
  const remaining = length - characters.length;
  if (remaining > 0) characters.push(...generateSecureRandomString(remaining, alphabet, getRandomBytes));

  for (let index = characters.length - 1; index > 0; index--) {
    const max = index + 1;
    const limit = 256 - (256 % max);
    let selected = 0;
    do {
      const bytes = getRandomBytes(1);
      if (!(bytes instanceof Uint8Array) || bytes.length !== 1) {
        throw new TypeError("The random-byte provider returned invalid data.");
      }
      selected = bytes[0];
    } while (selected >= limit);
    const swapIndex = selected % max;
    [characters[index], characters[swapIndex]] = [characters[swapIndex], characters[index]];
  }

  return characters.join("");
}
