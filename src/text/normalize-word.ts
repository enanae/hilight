/**
 * A word's key in its language (word-key.ts), remembered. Kept apart from the tokenizer so that code which only
 * compares words (the reader's corrections on the start page) does not bring the whole word splitter into the first
 * download (launch checklist 4.7).
 */
import { wordKeyOf } from './word-key';

/** normalizeWord's answers by locale: a chapter repeats its words, and each of its tens of thousands is normalised as it is marked. */
const normalised = new Map<string, Map<string, string>>();
/** Past this many words a locale's answers are dropped and kept again from the start, so that the map stays small. */
const MAX_NORMALISED = 50_000;

/** The word's key in the language (src/text/word-key.ts), remembered. */
export function normalizeWord(word: string, locale: string): string {
  let known = normalised.get(locale);
  if (!known) normalised.set(locale, (known = new Map()));
  let key = known.get(word);
  if (key === undefined) {
    if (known.size >= MAX_NORMALISED) known.clear();
    key = wordKeyOf(word, locale);
    known.set(word, key);
  }
  return key;
}
