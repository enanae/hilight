/** What the app's own three levels are for, said in a level button's title while the reader keeps those levels. */
import { DEFAULT_LEVELS, type LevelConfig } from '../levels/config';

/** Whether the levels are the app's own: the same ids and names, in the same order. */
export function hasDefaultLevels(config: LevelConfig): boolean {
  return (
    config.length === DEFAULT_LEVELS.length &&
    config.every((level, i) => level.id === DEFAULT_LEVELS[i]!.id && level.name === DEFAULT_LEVELS[i]!.name)
  );
}

/** What each of the app's own levels is for, in a level button's title, one level at a time. */
export const LEVEL_PURPOSE: Readonly<Record<number, string>> = { 0: 'New to you', 1: 'You are practising it', 2: 'Known words have no underline' };

/**
 * The same, short enough to stand under the level's name at the end of the low word panel's button row (word panel
 * focus group, 9 Dec): the full sentences did not fit there beside Translate the sentence and Fix on a phone.
 */
export const LEVEL_PURPOSE_SHORT: Readonly<Record<number, string>> = { 0: 'New to you', 1: 'Practising', 2: 'No underline' };
