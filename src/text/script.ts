/** Guessing a text's language from its writing system. */
import { descriptionOf, OFFERED } from '../languages/all';
import { known, type Alphabet } from '../languages/shape';
import { isRightToLeft } from '../languages/writing';

/** The letters of each alphabet that points to a language, or to a few. */
const LETTERS_OF: readonly (readonly [Alphabet, RegExp])[] = [
  ['Hangul', /\p{Script=Hangul}/u],
  ['Chinese characters and kana', /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u],
  ['Arabic', /\p{Script=Arabic}/u],
  ['Cyrillic', /\p{Script=Cyrillic}/u],
  ['Thai', /\p{Script=Thai}/u],
  ['Devanagari', /\p{Script=Devanagari}/u],
];

/** Share of the letters one script needs to name the text's language. */
const MAJORITY = 0.6;
const LETTER = /\p{L}/u;

/**
 * The language a text's writing system points to, or null when it is in the Latin alphabet, or mixed without a clear
 * majority. Letters are counted one per character, so a Hangul syllable or a Han character weighs as much as one Latin
 * letter.
 */
export function languageOfScript(sample: string): string | null {
  const letters = [...sample].filter((char) => LETTER.test(char));
  for (const [alphabet, pattern] of LETTERS_OF) {
    const inAlphabet = letters.filter((char) => pattern.test(char));
    if (inAlphabet.length > 0 && inAlphabet.length >= letters.length * MAJORITY) return languageByOwnLetters(alphabet, inAlphabet);
  }
  return null;
}

/**
 * Of the languages in an alphabet, the one whose own letters the text has most of (ї for Ukrainian, ы for Russian, kana
 * for Japanese); without any, the one that has none of its own (Chinese), or the first.
 */
function languageByOwnLetters(alphabet: Alphabet, letters: readonly string[]): string | null {
  const languages = OFFERED.filter(({ writing }) => writing.alphabet === alphabet);
  let found = languages.find(({ writing }) => !known(writing.ownLetters)) ?? languages[0];
  let most = 0;
  for (const language of languages) {
    const own = known(language.writing.ownLetters);
    const count = own ? letters.filter((char) => own.letters.test(char)).length : 0;
    if (count > most && count >= letters.length * (own?.leastShare ?? 0)) [found, most] = [language, count];
  }
  return found?.code ?? null;
}

/**
 * Whether a translation still has letters of the alphabet it was translated from: the engine left a word it does not
 * know as it was, or wrote another of that alphabet's characters (Chinese 沾了 came out as 澾; Ane, 29 Dec 2026). Never
 * where both languages are written in that alphabet, or the text is in the Latin one, where names and borrowed words
 * are spelled the same.
 */
export function hasLettersLeftFrom(from: string, translation: string, to: string): boolean {
  const alphabet = descriptionOf(from)?.writing?.alphabet;
  const letters = LETTERS_OF.find(([name]) => name === alphabet)?.[1];
  return letters !== undefined && descriptionOf(to)?.writing?.alphabet !== alphabet && letters.test(translation);
}

/**
 * The attributes of an element that holds the book's text outside the page (a sentence in Vocabulary, Sort, History):
 * its language, for the typeface and the voice, and its direction when it is written right to left, since the app's
 * own text around it runs left to right. Spread on the element: `<p {...bookText(language)}>`.
 */
export function bookText(language: string): { lang: string; dir?: 'rtl' } {
  return isRightToLeft(language) ? { lang: language, dir: 'rtl' } : { lang: language };
}

/**
 * The arrow from a form as printed to its dictionary form ("casa → casas"),
 * pointing the way the language is read: "←" in right-to-left text, where the
 * printed form stands on the right.
 */
export function formArrow(language: string): '→' | '←' {
  return isRightToLeft(language) ? '←' : '→';
}
