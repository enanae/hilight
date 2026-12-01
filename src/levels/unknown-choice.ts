/**
 * Two ways back to unknown in a level row (the word popup's and the phrase
 * sheet's), tried side by side before one is kept (launch plan B11):
 *
 * - 'button': Unknown is a button of the row like any level, pressed while
 *   the word or phrase is not saved;
 * - 'again': the row has no Unknown button; nothing is pressed while nothing
 *   is saved, and tapping the pressed level again clears it (unknown again).
 *
 * The same rule holds for words and phrases. Pure: the reader's choice is
 * kept in app/unknown-choice.ts.
 */
import { UNKNOWN, type Level } from '../types';
import type { LevelConfig, LevelDef } from './config';

export const UNKNOWN_CHOICES = ['button', 'again'] as const;
export type UnknownChoice = (typeof UNKNOWN_CHOICES)[number];

export function isUnknownChoice(value: unknown): value is UnknownChoice {
  return UNKNOWN_CHOICES.includes(value as UnknownChoice);
}

/** The levels the row shows, in order: all of them, or all but Unknown. */
export function rowLevels(config: LevelConfig, choice: UnknownChoice): LevelDef[] {
  return choice === 'button' ? [...config] : config.filter((level) => level.id !== UNKNOWN);
}

/** The level shown pressed for a word or phrase at `current` (a displayed level), or null for none. */
export function pressedLevel(current: Level | null, choice: UnknownChoice): Level | null {
  if (choice === 'again' && current === UNKNOWN) return null;
  return current;
}

/** What a tap on `tapped` gives a word or phrase now at `current`, and whether that tap cleared its level. */
export function levelAfterTap(current: Level | null, tapped: Level, choice: UnknownChoice): { level: Level; cleared: boolean } {
  if (choice === 'again' && tapped === current) return { level: UNKNOWN, cleared: true };
  return { level: tapped, cleared: false };
}
