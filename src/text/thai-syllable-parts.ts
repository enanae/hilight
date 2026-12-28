/** The smallest parts a cut can fall between: a consonant with the vowels and marks that belong to it. */
export const SYLLABLE_PARTS = /[เแโใไ]?[\u0E01-\u0E2E](?:[\p{M}\u0E30\u0E32\u0E33\u0E45]|[\u0E01-\u0E2E]\u0E4C)*|./gsu;
