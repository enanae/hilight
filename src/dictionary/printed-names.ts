/** The names a word may be, spelled with capitals: by how the page prints it, or guessed for a word from a list. */
import { ownCapitals } from './casing';
import { primaryLanguage } from '../text/word-key';

/** The word with the capitals it is printed with (Hà Nội, USA), then with the first one alone (Usa); none when it is printed in lower case. */
export function printedNames(language: string, word: string, printed: string | undefined): string[] {
  if (printed === undefined) return likelyNames(language, word);
  const locale = primaryLanguage(language);
  const [first = ''] = [...(printed ?? '')];
  const [initial = '', ...rest] = [...word];
  const capital = initial.toLocaleUpperCase(locale) + rest.join('');
  const spelled = ownCapitals(language, word, printed);
  const names = [...(spelled ? [spelled] : []), ...(first === first.toLocaleLowerCase(locale) ? [] : [capital])];
  return [...new Set(names)].filter((name) => name !== word);
}

/** The longest word that is also asked for as a short form in capitals, when nobody knows how it was printed. */
const SHORT_FORM_LETTERS = 5;

/**
 * The names a saved word may be when nobody knows how it was printed (the Vocabulary list): a capital on each of its
 * pieces (hà nội: Hà Nội), or a short form (usa: USA). Asked for only once the word itself has no entry.
 */
export function likelyNames(language: string, word: string): string[] {
  const locale = primaryLanguage(language);
  const pieces = word.replace(/(^|[\s-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase(locale));
  const several = /[\s-]/u.test(word);
  const short = !several && [...word].length > 1 && [...word].length <= SHORT_FORM_LETTERS;
  return [...(several ? [pieces] : []), ...(short ? [word.toLocaleUpperCase(locale)] : [])].filter((name) => name !== word);
}
