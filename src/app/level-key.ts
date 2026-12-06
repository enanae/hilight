/**
 * The one-line key under a panel's levels for a reader's first marks (study D3-A): what each level is for. Shown
 * only with the app's own three levels (a reader's own levels say what they mean in their names), and only while the
 * reader has saved fewer than KEY_UNTIL words in the language. Decided once per visit, so that the band never
 * changes height under the reader's thumb while they mark.
 */
import { DEFAULT_LEVELS, type LevelConfig } from '../levels/config';

export const KEY_UNTIL = 10;
export const LEVEL_KEY_TEXT = 'Unknown: new · Learning: practising · Known: plain text · Ignore: names and other languages';

let decided: boolean | null = null;

export function hasDefaultLevels(config: LevelConfig): boolean {
  return (
    config.length === DEFAULT_LEVELS.length &&
    config.every((level, i) => level.id === DEFAULT_LEVELS[i]!.id && level.name === DEFAULT_LEVELS[i]!.name)
  );
}

/** Whether this visit shows the key: the first panel of the visit decides. */
export function levelKeyShown(config: LevelConfig, savedWords: number): boolean {
  decided ??= hasDefaultLevels(config) && savedWords < KEY_UNTIL;
  return decided;
}

/** For tests: forget this visit's decision. */
export function forgetLevelKey(): void {
  decided = null;
}

/** What each of the app's own levels is for, in a level button's title (the key's words, one level at a time). */
export const LEVEL_PURPOSE: Readonly<Record<number, string>> = { 0: 'New to you', 1: 'You are practising it', 2: 'You know it: plain text' };
