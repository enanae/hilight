/** Every row of Vocabulary's word list, grouped before the search so that a row keeps all its forms whatever is typed. */
import { useMemo } from 'preact/hooks';
import type { WordLevel } from '../../../types';
import { groupWords, wordsAndForms, type WordGroup } from '../../../vocab/groups';
import { keptNameOrder, type NameOrder } from '../../../vocab/name-order';
import { vocabulary } from '../../../vocab/vocabulary';

export interface AllGroups {
  allGroups: WordGroup[];
  /** The words and their forms in the language's A to Z order, put in order once: for every order of the list. */
  byName: NameOrder;
}

/**
 * The forms the saved levels follow group words too, where the panel's own lemmas do not know them. The reader's own
 * list (no book) is grouped by them alone: each row is one word as every count of the reader's words counts it
 * (src/vocab/word-count.ts), so that "Search 855 words" and the level totals agree (R22 hana-2, lucia-2).
 * Where a word's level is kept under another word, that word's row is its row, before the panel's own dictionary
 * form: one saved word is one row, as the counts count it (R23 youssef-5: نَائِمَةٌ, kept under نام, made three
 * rows, نام, نائم by its definition and تنام by its own, and "15 words" for 12 saved).
 */
export function useAllGroups(words: WordLevel[], lemmas: ReadonlyMap<string, string | null>, lang: string, bookMode: boolean): AllGroups {
  return useMemo(() => {
    const known = new Map(bookMode ? lemmas : []);
    for (const w of words) {
      const key = vocabulary.levelWord(lang, w.word);
      if (key !== w.word) known.set(w.word, key);
    }
    const byName = keptNameOrder(wordsAndForms(words, known), lang);
    return { allGroups: groupWords(words, known, undefined, byName), byName };
  }, [words, lemmas, lang, bookMode]);
}
