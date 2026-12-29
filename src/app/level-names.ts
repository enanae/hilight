/**
 * Whether the level buttons show their names (Unknown, Learning, Known) or only each level's look on "Aa".
 *
 * New readers did not know what three "Aa" buttons were for, while readers who know the colours liked them as they are
 * (first-impression interviews, 24 Dec 2026). So names are for readers who are new, and the choice is made once: a
 * reader with few saved words has names and keeps them however many words they save later, and one with more keeps "Aa".
 * After a long time away names come back, unless the reader chose in Settings.
 */
import { keptSetting } from '../kept-setting';
import { readStored, writeStored } from '../storage';
import type { LevelConfig } from '../levels/config';
import { hasAtLeastWords } from '../vocab/db';

export const LEVEL_NAMES_KEY = 'hilight-level-names';
export const LAST_VISIT_KEY = 'hilight-last-visit';

/** 'names' and 'samples' were chosen by HiLight, the other two by the reader in Settings: those are never changed. */
export type StoredLevelNames = 'names' | 'samples' | 'names-chosen' | 'samples-chosen';

/** With fewer saved words than this, in all languages together, the buttons start with names. */
export const NAMES_BELOW = 50;
/** After this long without a visit, the names come back: the reader may have forgotten the colours. */
export const NAMES_AGAIN_AFTER_MS = 60 * 24 * 60 * 60 * 1000;
/** The most levels, and the longest name, that a row on a phone has room for in letters as large as on "Aa". */
const MOST_LARGE = 3;
const LONGEST_LARGE = 9;

export function isStoredLevelNames(value: unknown): value is StoredLevelNames {
  return value === 'names' || value === 'samples' || value === 'names-chosen' || value === 'samples-chosen';
}

/** Until it is known how many words the reader has saved, nothing is stored and the buttons show "Aa", as before. */
const kept = keptSetting<StoredLevelNames | null>(LEVEL_NAMES_KEY, {
  read: (stored) => (isStoredLevelNames(stored) ? stored : null),
  write: (names) => names,
});

export function keepLevelNames(value: StoredLevelNames): void {
  kept.value = value;
}

/** Whether the reader has names on the level buttons, where they fit (LevelNamesFit.tsx). */
export function levelNamesShown(): boolean {
  return kept.value === 'names' || kept.value === 'names-chosen';
}

/** The reader's choice in Settings. */
export function chooseLevelNames(names: boolean): void {
  keepLevelNames(names ? 'names-chosen' : 'samples-chosen');
}

/**
 * Whether the names of these levels are in large letters. More levels, or longer names, are in small ones, on two lines
 * where a name has two words (number 23 of the design session on five levels, Ane, 28 Dec 2026).
 */
export function levelNamesLarge(shown: LevelConfig): boolean {
  return shown.length <= MOST_LARGE && shown.every((level) => level.name.length <= LONGEST_LARGE);
}

/** At start: choose for a reader for whom nothing is chosen yet, and bring names back after a long time away. */
export async function settleLevelNames(now = Date.now()): Promise<void> {
  const last = Number(readStored(LAST_VISIT_KEY)) || now;
  writeStored(LAST_VISIT_KEY, String(now));
  const before = kept.peek();
  if (before === null) {
    const usual = (await hasAtLeastWords(NAMES_BELOW)) ? 'samples' : 'names';
    // Chosen while the words were counted, here or in another tab: that stays.
    keepLevelNames(kept.peek() ?? usual);
  } else if (before === 'samples' && now - last >= NAMES_AGAIN_AFTER_MS) keepLevelNames('names');
}

/**
 * After a backup is restored: a device that chose names while it was empty shows "Aa" to a reader who brings many words
 * from a backup made before this setting existed.
 */
export async function settleLevelNamesAfterRestore(backupSaysIt: boolean): Promise<void> {
  if (backupSaysIt || kept.peek() !== 'names' || !(await hasAtLeastWords(NAMES_BELOW))) return;
  // Chosen in Settings while the words were counted, here or in another tab: that stays.
  if (kept.peek() === 'names') keepLevelNames('samples');
}
