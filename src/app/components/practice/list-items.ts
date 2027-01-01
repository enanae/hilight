/**
 * What the reader's own lists mean for Practice, in one place (rounds of 27 Dec 2026). A list the reader chooses is asked
 * whole: all 8 readers asked expected its Unknown and Known words too. Those words are at levels that Practice does not
 * ask by itself, so they come only from their lists, and an answer never moves them from the level the reader chose.
 */
import { phraseStore } from '../../../phrases/store';
import { knownToday, madeKnownByPractice, type PracticeRecord } from '../../../practice/schedule';
import { prune } from '../../../practice/store';
import type { StartStep } from '../../../practice/steps';
import type { Level } from '../../../types';
import { ignoredIn } from '../../../vocab/ignored-words';
import { vocabulary } from '../../../vocab/vocabulary';
import { itemsOnLists, wordList } from '../../../vocab/word-lists';
import { phraseIdOf } from '../../../practice/items';
import { isPractised } from '../../warm-up';

/** The words and phrases a list gives now, at any level: not the ones known today, ignored words or deleted phrases. */
export function itemsOfList(lang: string, id: string, recordOf: (item: string) => PracticeRecord | undefined, now: number): string[] {
  const ignored = ignoredIn(lang);
  return (wordList(lang, id)?.items ?? []).filter((item) => {
    const phrase = phraseIdOf(item);
    const gone = phrase === null ? ignored(item) : !phraseStore.get(lang, phrase);
    return !gone && !knownToday(recordOf(item), now);
  });
}

/** Whether only a list can have asked for an item at this level, with this record before the answer. */
export function onlyFromList(starts: ReadonlyMap<Level, StartStep>, level: Level, before: PracticeRecord | undefined): boolean {
  return !isPractised(starts, level) && !madeKnownByPractice(level, before);
}

/** The words that can have a practice record: the saved ones, and those on a list, whatever their level. */
function wordsPractised(lang: string, saved: readonly string[]): Set<string> {
  return new Set([...saved, ...itemsOnLists(lang).map((item) => vocabulary.levelWord(lang, item))]);
}

/** Of a session's items, the ones still saved or on a list, and not ignored since. */
export function stillPractised(lang: string, saved: readonly string[], items: readonly string[]): string[] {
  const words = wordsPractised(lang, saved);
  const ignored = ignoredIn(lang);
  return items.filter((item) => {
    const phrase = phraseIdOf(item);
    if (phrase !== null) return phraseStore.get(lang, phrase) !== undefined;
    return !ignored(item) && (vocabulary.level(lang, vocabulary.levelWord(lang, item)) !== 0 || words.has(item));
  });
}

/** Drops the records of words neither saved nor on a list any more. */
export function pruneWords(lang: string, saved: readonly string[]): void {
  const words = wordsPractised(lang, saved);
  if (words.size > 0) prune(lang, words);
}
