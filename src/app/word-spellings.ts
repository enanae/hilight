/** Under which spellings the reader may have met one word: what is kept per spelling is then found for the word. */
import { levelForms } from '../vocab/level-forms';
import { vocabulary } from '../vocab/vocabulary';
import { spellingKeyOf, wordKeyOf } from '../text/word-key';

/**
 * The word itself. It may be given as the dictionary writes it ("Global"), while the page's word is kept in lower case;
 * a capitalised word saved as itself is another word.
 */
export function ownSpellings(language: string, word: string): string[] {
  const spelling = spellingKeyOf(word, language);
  const isSaved = vocabulary.level(language, spelling) !== 0;
  return isSaved ? [spelling] : [...new Set([spelling, wordKeyOf(word, language)])];
}

/** The word, the word its level goes to, and that word's other forms, each once. */
export function spellingsOf(language: string, word: string): string[] {
  const own = ownSpellings(language, word);
  const saved = vocabulary.levelWord(language, own.at(-1)!);
  return [...new Set([...own, saved, ...levelForms.formsOf(language, saved)])];
}
