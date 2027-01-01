/**
 * What decides now how a language's text is split into words, besides the app's own code and the browser: the language
 * pack in use, the reader's corrections and set-aside words, the joined verbs learnt, the words marked with the other
 * Japanese pack, and which word lists are loaded.
 * A read of a book kept on the device (vocab/kept-reads.ts) is used again only under the same key, so that no reader
 * meets the word splits of a pack, a correction or a list that has changed since.
 *
 * Each module that holds such a thing describes it for its language. tests/splitting-key.test.ts goes through every
 * module the word splitting imports, and fails for one that holds something changeable and is not named here.
 */
import { formTableKey } from '../forms/tables-in-use';
import { japaneseMarkedWordsKey } from './analysers/japanese-marked-words';
import { chineseScriptKey } from './chinese-script';
import { correctionsKey } from './corrections';
import { grammarListsKey } from './grammar-lists';
import { hyphenatedWordsKey } from './hyphenated-words';
import { particleVerbsKey } from './particle-verbs';
import { skippedWordsKey } from './skipped-words';
import { textHash } from './text-hash';
import { thaiWordsKey } from './thai-words';
import { analyserKey } from './tokenizer';
import { vietnameseWordsKey } from './vietnamese-words';

const PARTS: readonly ((language: string) => string)[] = [
  correctionsKey,
  skippedWordsKey,
  particleVerbsKey,
  formTableKey,
  grammarListsKey,
  hyphenatedWordsKey,
  vietnameseWordsKey,
  thaiWordsKey,
  chineseScriptKey,
  japaneseMarkedWordsKey,
];

/** The key of the language's word splitting as it is now; null when its analyser does not say which it is. */
export function splittingKey(language: string): string | null {
  const analyser = analyserKey(language);
  if (analyser === null) return null;
  return `${analyser} ${textHash(JSON.stringify(PARTS.map((describe) => describe(language))))}`;
}
