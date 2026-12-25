/** The lists of words that the text of some languages is split with, loaded before a book is shown or cards are imported. */
import { loadHyphenatedWords } from './hyphenated-words';
import { hasThaiWords, loadThaiWords } from './thai-words';
import { loadVietnameseWords } from './vietnamese-words';
import { primaryLanguage } from './word-key';

/**
 * Vietnamese: load the list of words of more than one syllable (vietnamese-words.ts); French and Portuguese: the
 * list of words written with a hyphen (hyphenated-words.ts); Thai: fetch the list of compounds the browser cuts
 * in two (thai-words.ts). Resolves true when one newly came into use.
 */
export async function loadWordList(code: string): Promise<boolean> {
  const base = primaryLanguage(code);
  const [syllables, hyphens, compounds] = await Promise.all([
    base === 'vi' ? loadVietnameseWords() : false,
    loadHyphenatedWords(code),
    base === 'th' && !hasThaiWords() ? loadThaiWords() : false,
  ]);
  return syllables || hyphens || compounds;
}
