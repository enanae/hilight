/**
 * The reader's choice of how a level row gets back to unknown
 * (levels/unknown-choice.ts), kept in localStorage, and what a level row's
 * n-th option means under it: for the buttons (StatusChoice.tsx) and the
 * number keys (word-mode.ts, popup-keys.ts) alike.
 */
import { effect, signal } from '@preact/signals';
import { displayLevel } from '../levels/config';
import { isUnknownChoice, levelAfterTap, rowLevels, type UnknownChoice } from '../levels/unknown-choice';
import { readStored, writeStored } from '../storage';
import type { Level } from '../types';
import { levels } from './state';

export const UNKNOWN_CHOICE_KEY = 'hilight-unknown-choice';

const stored = readStored(UNKNOWN_CHOICE_KEY);
/** 'button' (the default) or 'again'. */
export const unknownChoice = signal<UnknownChoice>(isUnknownChoice(stored) ? stored : 'button');
effect(() => void writeStored(UNKNOWN_CHOICE_KEY, unknownChoice.value));

/**
 * The level that choosing the row's option at `place` (1 for the first)
 * gives a word or phrase whose stored level is `current`, and whether that
 * cleared it; null when the row has no such option.
 */
export function chooseInRow(current: number | null, place: number): { level: Level; cleared: boolean } | null {
  const option = rowLevels(levels.value, unknownChoice.value)[place - 1];
  if (!option) return null;
  const shown = current === null ? null : displayLevel(levels.value, current);
  return levelAfterTap(shown, option.id, unknownChoice.value);
}
