/**
 * Once on this device, when Thai is read: words that an earlier version took as one and that are now two or more give
 * their level to those that have none. Until 24 Dec 2026 ไม่ใช่ "is not" was one word; now it is ไม่ "not" and ใช่ "to be
 * so", and a reader who had marked it as Known found ใช่ unmarked in the same sentence (red team, 25 Dec 2026).
 *
 * The saved word stays as it is, and no level the reader gave is changed. A name that was cut in pieces and is now
 * whole gets no level: the pieces' levels say nothing about it.
 */
import { readStored, writeStored } from '../storage';
import { loadThaiWords, thaiWordsApart } from '../text/thai-words';
import type { Level, WordLevel } from '../types';
import { levelOrder, undoSet, vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { showUndo } from './state';

const THAI = 'th';
/** localStorage: when the reader's Thai words were gone through, "2026-12-26T08:00:00.000Z"; empty when they are to be gone through again. */
export const THAI_APART_KEY = 'hilight-thai-words-apart';
/** At most this many words are named in the message. */
const NAMED = 3;

/** The levels for the words that have none: each the level furthest along of the longer words it was part of. */
export function levelsOfParts(saved: ReadonlyMap<string, Level>, partsOf: (word: string) => readonly string[] | undefined): WordLevel[] {
  const given = new Map<string, Level>();
  for (const [word, level] of saved) {
    for (const part of partsOf(word) ?? []) {
      if (saved.has(part)) continue;
      const other = given.get(part);
      if (other === undefined || levelOrder(level) > levelOrder(other)) given.set(part, level);
    }
  }
  return [...given].map(([word, level]) => ({ word, level }));
}

/** What the message says of the words given a level. */
export function partsMessage(entries: readonly WordLevel[]): string {
  const splits = 'HiLight now splits some longer Thai words in two.';
  const named = entries.slice(0, NAMED).map(({ word }) => `“${word}”`);
  if (entries.length === 1) return `${splits} ${named[0]} now has the level you gave the longer word.`;
  const list = `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
  const which = entries.length > NAMED ? `${formatCount(entries.length)} words, such as ${list},` : list;
  return `${splits} ${which} now have the levels you gave the longer words.`;
}

/** Give the parts of the reader's Thai words their levels, once. Returns how many words got one. */
export async function giveThaiPartsLevels(language: string): Promise<number> {
  if (language !== THAI || readStored(THAI_APART_KEY)) return 0;
  // Without the list (offline) nothing can be told: it waits for the next opening.
  if (!(await loadThaiWords())) return 0;
  await vocabulary.load(THAI);
  const saved = new Map(vocabulary.saved(THAI).map(({ word, level }) => [word, level]));
  const entries = levelsOfParts(saved, thaiWordsApart);
  if (entries.length > 0) {
    const previous = await vocabulary.set(THAI, entries, { exact: true });
    showUndo(partsMessage(entries), undoSet(vocabulary, THAI, previous), { place: 'what-changed', key: `${THAI}-words-apart` });
  }
  writeStored(THAI_APART_KEY, new Date().toISOString());
  return entries.length;
}

/** Thai words from a backup are here, perhaps saved before the change: they are gone through at the next book. */
export function forgetThaiParts(languages: Iterable<string>): void {
  if ([...languages].includes(THAI)) writeStored(THAI_APART_KEY, '');
}
