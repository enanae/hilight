/** The level of a session's item, a saved word or phrase: as it is now, and stored when an answer or the reader changes it. */
import { displayLevel, type LevelConfig } from '../../../levels/config';
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { PHRASE_PRACTICE_KEY, records, saveRecord, type RecordsKey } from '../../../practice/store';
import type { Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { phraseIdOf } from '../../../practice/items';

/** The level the item shows in the book. */
export function levelOfItem(lang: string, config: LevelConfig, item: string): Level {
  const id = phraseIdOf(item);
  return displayLevel(config, id === null ? vocabulary.level(lang, item) : (phraseStore.get(lang, id)?.level ?? 0));
}

/** The item's level in the book: a phrase's, or a word's under the word its level belongs to. */
export async function storeLevel(lang: string, item: string, level: Level): Promise<void> {
  const id = phraseIdOf(item);
  if (id !== null) {
    const phrase = phraseStore.get(lang, id);
    if (phrase) await phraseStore.put({ ...phrase, level: level as SavedPhrase['level'] });
    return;
  }
  await vocabulary.set(lang, [{ word: vocabulary.levelWord(lang, item), level }]);
}

/** The reader's choice on the end screen: the item's level, and its record's level, so that its step stays. */
export async function chooseLevel(lang: string, item: string, level: Level): Promise<void> {
  const id = phraseIdOf(item);
  if (id !== null) keepStep(lang, id, level, PHRASE_PRACTICE_KEY);
  else keepStep(lang, vocabulary.levelWord(lang, item), level);
  await storeLevel(lang, item, level);
}

/** A level the reader chose on the end screen keeps the step the session reached (a mark in the book starts it again). */
function keepStep(lang: string, item: string, level: Level, key?: RecordsKey): void {
  const record = (key ? records(lang, key) : records(lang))[item];
  if (record) saveRecord(lang, item, { ...record, level }, ...(key ? [key] : []));
}
