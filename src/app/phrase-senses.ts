/**
 * Senses that a dictionary gives for a word only inside a phrase: Danish bakke "in the phrase bakke op: to back
 * (up), to support", Swedish lade "in the expressions lade som om (“to pretend”) and lade til (“to seem”)". Shown
 * first for "begge to er bakket ud igen" (both backed out again), such a sense said nearly the opposite (root-cause
 * check of 14 Dec 2026). A sense like that fits only where its phrase stands.
 */

/** How a sense that names its phrase starts: "in the phrase X", "(in the expressions X and Y)", "in idioms such as X". */
const NAMES_PHRASE = /^\(?\s*in (?:the |some )?(?:set |idiomatic )?(?:phrases?|expressions?|idioms?|constructions?)(?: such as| like)? (.+?)(?:\s*[:;()]|$)/iu;

/** A word of a phrase as the sentence may print it: lower case, without the quotation marks around a gloss. */
const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}'’-]+/u)
    .filter(Boolean);

/**
 * The phrases a sense names (each as its words), or null when it names none. A gloss in quotation marks after a
 * phrase is not part of it ("lade som om (“to pretend”)").
 */
export function phrasesOfSense(text: string): string[][] | null {
  const glossless = text.trim().replace(/\(\s*[“"‘][^)]*\)/gu, ' ').replace(/[“"‘][^”"’]*[”"’]/gu, ' ');
  const named = NAMES_PHRASE.exec(glossless)?.[1];
  if (!named) return null;
  const phrases = named
    .split(/,|\band\b|\bor\b|\//u)
    .map(wordsOf)
    .filter((words) => words.length > 1);
  return phrases.length > 0 ? phrases : null;
}

/**
 * Whether a sense is one of a phrase that does not stand in the sentence: some word of each phrase it names, other
 * than the word itself, is missing from the sentence. False for a sense that names no phrase, and when the phrase's
 * other words are all there ("bakke op" in "de bakker op om ham").
 */
export function senseOutsideItsPhrase(text: string, sentence: string, word: string): boolean {
  const phrases = phrasesOfSense(text);
  if (!phrases) return false;
  const printed = new Set(wordsOf(sentence));
  const self = word.toLowerCase();
  // The word itself may stand in another form (bakket for bakke): only the phrase's other words are looked for.
  const others = phrases.map((words) => words.filter((w) => w !== self && !self.startsWith(w)));
  if (others.some((words) => words.length === 0)) return false;
  return !others.some((words) => words.every((w) => printed.has(w)));
}
