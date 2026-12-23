/** What the reader does to a phrase on its page in Vocabulary. */
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { levelSet } from '../../../sound/feedback';
import type { Level } from '../../../types';
import { say } from '../../announce';
import { sayInPlace } from '../../state';
import { ALL_ROWS } from './use-choosing';

/** A phrase's level, picked in its sheet: saved at once, with the sound and the spoken line a word's gets. */
export async function choosePhraseLevel(row: SavedPhrase, level: Level, levelName: string): Promise<void> {
  const saved = phraseStore.get(row.language, row.id) ? row.saved : new Date().toISOString();
  await phraseStore.put({ ...row, level, saved });
  levelSet(level);
  say(`${row.text}: ${levelName}`);
}

/** Forget this phrase: the top of the list says so with Undo. */
export async function forgetPhrase(row: SavedPhrase): Promise<void> {
  const removed = await phraseStore.remove(row.language, row.id);
  if (removed) sayInPlace('vocab-row', ALL_ROWS, `“${removed.text}” is no longer saved.`, () => phraseStore.put(removed));
}
