/**
 * The definition a card shows for a word in its sentence, first in the word's entry, for Practice and Sort: the one
 * rule for both (sentence-help.ts, entryForSentence), and how long a card waits for it.
 */
import { wordTypesNow } from '../dictionary/word-types';
import type { DictionaryEntry } from '../types';
import { standsFor } from '../vocab/stands-for';
import { entryForSentence, splitAtWord } from './sentence-help';
import { entryShowing } from './shown-definition';

/** How long a card waits for its sentence's translation to choose the sense; after that it uses the dictionary's order. */
const FIT_WAIT_MS = 1500;

/**
 * The entry with the sense that fits the card's sentence first (的 in its sentence is the particle). The card does not
 * wait long for it: the translation goes on in the background, for this word's next card. Until then the sentence's
 * own words choose where they can (我得走 asks 得 as "must", break test 18 Dec 2026).
 */
export function entryForCard(entry: DictionaryEntry, word: string, sentence: string | null, lang: string): Promise<DictionaryEntry> {
  const around = sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, word, lang)) : null;
  let untranslated = entryShowing(entry, { language: lang, word, around }, wordTypesNow(lang));
  // The printed word's own definition needs no translation: "abuela", which has the level of abuelo, is never asked as "grandfather".
  void entryForSentence(entry, word, sentence, lang, { translated: false }).then((found) => (untranslated = found), () => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<DictionaryEntry>((resolve) => (timer = setTimeout(() => resolve(untranslated), FIT_WAIT_MS)));
  return Promise.race([entryForSentence(entry, word, sentence, lang), late]).finally(() => clearTimeout(timer));
}
