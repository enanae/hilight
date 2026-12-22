/**
 * Whether the reader has used both Japanese language packs, and the saved words that Japanese text is then read by, so
 * that a word marked with one pack keeps its level with the other (src/text/analysers/japanese-marked-words.ts). The
 * smaller pack is everyone's first, so a reader who has used the larger one may have words of both. A backup says so
 * too: an iPhone always uses the smaller pack, also for words marked with the larger one on a laptop.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { readByMarkedWords } from '../text/analysers/japanese-marked-words';
import { vocabulary } from '../vocab/vocabulary';

/** localStorage: "yes" once the larger Japanese pack was in use, here or on the device a backup came from. */
export const BOTH_JAPANESE_PACKS_KEY = 'hilight-both-japanese-packs';

export const cleanBothPacks = (value: unknown): 'yes' | undefined => (value === 'yes' ? 'yes' : undefined);

/** Goes up when a backup says so: Japanese on the page is then read again (analysers.ts). */
export const bothPacksFromBackup = signal(0);

export const noteBothPacksUsed = (): void => void writeStored(BOTH_JAPANESE_PACKS_KEY, 'yes');

const usedBoth = (): boolean => cleanBothPacks(readStored(BOTH_JAPANESE_PACKS_KEY)) !== undefined;

/** Read Japanese text by the words saved now. Resolves to whether there are any to read it by. */
export async function readByWordsSavedNow(): Promise<boolean> {
  if (!usedBoth()) return false;
  await vocabulary.load('ja');
  const words = vocabulary.saved('ja').map(({ word }) => word);
  readByMarkedWords(new Set(words));
  return words.length > 0;
}

/** Read Japanese text as the pack does: while it starts, the saved words may be printed forms that are still to be moved (marked-without-pack.ts). */
export const readAsThePackDoes = (): void => readByMarkedWords(new Set());
