/** The lists that text is split into words with, loaded before a book is shown or cards are imported. */
import { grammarListsKey, loadGrammarLists } from './grammar-lists';
import { loadHyphenatedWords } from './hyphenated-words';
import { hasThaiWords, loadThaiWords } from './thai-words';
import { loadVietnameseWords } from './vietnamese-words';
import { primaryLanguage } from './word-key';

/**
 * The lists a page is split into words with. Every language: its grammar words (grammar-lists.ts). Vietnamese: the
 * list of words of more than one syllable (vietnamese-words.ts); French and Portuguese: the list of words written
 * with a hyphen (hyphenated-words.ts); Thai: the list of compounds the browser cuts in two (thai-words.ts).
 * Resolves true when one newly came into use.
 */
export async function loadWordLists(code: string): Promise<boolean> {
  const base = primaryLanguage(code);
  const [grammar, syllables, hyphens, compounds] = await Promise.all([
    loadGrammarWords(code),
    base === 'vi' ? loadVietnameseWords() : false,
    loadHyphenatedWords(code),
    base === 'th' && !hasThaiWords() ? loadThaiWords() : false,
  ]);
  return grammar || syllables || hyphens || compounds;
}

/** Load the language's grammar words. Resolves true when they newly came into use. */
async function loadGrammarWords(code: string): Promise<boolean> {
  const before = grammarListsKey(code);
  await loadGrammarLists(code);
  return grammarListsKey(code) !== before;
}
