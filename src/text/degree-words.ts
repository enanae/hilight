/**
 * Words that only ever come before an adjective or an adverb ("very", "so"): the word after one is read as an adjective
 * or adverb, in languages whose words no analyser classes (Token.wordClass). "Harry había sido siempre flaco y muy
 * bajo" is "short", not the preposition "under" (Ane's word panel, 10 Dec 2026). Only words that never come before a
 * noun or verb are listed: Spanish más ("más agua"), Italian molto ("molto tempo") and Portuguese muito ("muito tempo")
 * are not.
 */
const DEGREE_WORDS: Record<string, ReadonlySet<string>> = {
  en: new Set(['very']),
  es: new Set(['muy', 'tan']),
  fr: new Set(['très']),
  de: new Set(['sehr']),
  nl: new Set(['zeer']),
  nb: new Set(['veldig']),
  sv: new Set(['väldigt']),
};

/** The class the analysers name an adjective-or-adverb slot by; see SECTIONS_OF_CLASS in sense-fit.ts. */
export const AFTER_DEGREE_WORD = 'adjective or adverb';

/** The word's class from the word before it (the sentence's text before the word), when that says it; else undefined. */
export function classFromWordBefore(before: string, lang: string): string | undefined {
  const words = DEGREE_WORDS[lang];
  const last = before.match(/(\p{L}+)\s+$/u)?.[1];
  return words && last && words.has(last.toLowerCase()) ? AFTER_DEGREE_WORD : undefined;
}
