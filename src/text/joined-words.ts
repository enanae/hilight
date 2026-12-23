/**
 * Words that are two words joined, a preposition and an article ("del" is de + el, "au" is à + le, "im" is in + dem).
 * A phrase or an expression is read through them as their two words: "por debajo del metro" holds the saved phrase
 * "por debajo de" (Ane, 10 Dec), and "a través del vidrio" the expression "a través de". The words are counted in
 * real text for every language (the "joined" list of src/text/grammar-lists.ts).
 */
import { grammarLists } from './grammar-lists';
import { primaryLanguage } from './word-key';

/** The words a printed word stands for, in order: its two words when it is two joined, else the word itself (lower case). */
export function partsOf(word: string, language: string): readonly string[] {
  const lists = grammarLists(language);
  if (!lists.any('joined')) return [word];
  return lists.joined(word.toLocaleLowerCase(primaryLanguage(language))) ?? [word];
}
