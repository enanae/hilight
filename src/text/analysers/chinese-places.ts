/**
 * Where lindera, with the CC-CEDICT dictionary, puts the words of a Chinese
 * text: its pieces placed in the text, each run of characters split again by
 * the word counts once they are loaded (chinese-words.ts). This is the part of
 * the Chinese analyser that needs lindera, so it runs in the worker
 * (cedict.worker.ts); chinese.ts makes the words from it on the page.
 */
import { markSplitWords } from './chinese-split-words';
import { chineseWords, resplit } from './chinese-words';
import { place, readPieces, type LinderaTokenizer, type Placed } from './lindera';

export function chinesePlaces(tokenizer: LinderaTokenizer, text: string): Placed[] {
  const placed = place(text, readPieces(tokenizer, text));
  const words = chineseWords();
  return words ? markSplitWords(text, resplit(text, placed, tokenizer, words), tokenizer, words) : placed;
}
