/**
 * How many words the reader has saved in a language, and how many at each level: the one count that every screen
 * shows (R22 lucia-2, graham-3, hana-1 and 2, mats-5, priya-3). Vocabulary's search field and its level totals, the
 * end of Practice, a backup's message and the restore preview counted three different things (stored rows, the
 * list's rows, rows at a level), so that after a book joined word forms under their dictionary form one reader saw
 * 855, 960 and 1,663 for her Norwegian words, and the levels did not add up to the whole.
 *
 * A word is counted once, under the word whose level it shows (its dictionary form where one is known, see
 * vocabulary.ts levelWord): abrió and abrir saved apart are one word. Its level is its dictionary form's row, or,
 * where only forms have rows (forms at different levels kept apart, R21 design A), the form's level furthest along,
 * the level Vocabulary's row shows. Words that are names are not counted, as Vocabulary does not list them. So the
 * levels always add up to the whole.
 */
import { displayLevel, type LevelConfig } from '../levels/config';
import { correctionsFor } from '../text/corrections';
import type { Level, WordLevel } from '../types';
import { levelOrder, vocabulary } from './vocabulary';

export interface WordCount {
  /** Words saved, each counted once. */
  total: number;
  /** Words at each level shown (displayLevel), each counted once; levels with none are left out. */
  byLevel: Map<Level, number>;
}

/**
 * Each saved word once, by the word whose level it shows, with its level: `keyOf` gives that word (the row's own word
 * when it has no other). A key with a row of its own has that row's level; one with only forms' rows, the form's
 * level furthest along by `rank`. Rows at level 0 are not saved words.
 */
export function savedWordLevels(rows: readonly WordLevel[], keyOf: (word: string) => string, rank: (level: Level) => number): Map<string, Level> {
  const levels = new Map<string, Level>();
  const own = new Set<string>();
  for (const { word, level } of rows) {
    if (level === 0) continue;
    const key = keyOf(word);
    if (key === word) {
      levels.set(key, level);
      own.add(key);
      continue;
    }
    if (own.has(key)) continue;
    const was = levels.get(key);
    if (was === undefined || rank(level) > rank(was)) levels.set(key, level);
  }
  return levels;
}

/** The count of `savedWordLevels`, each level as `shown` shows it. */
export function countWords(rows: readonly WordLevel[], keyOf: (word: string) => string, rank: (level: Level) => number, shown: (level: Level) => Level = (level) => level, leaveOut?: ReadonlySet<string>): WordCount {
  const byLevel = new Map<Level, number>();
  let total = 0;
  for (const [key, level] of savedWordLevels(rows, keyOf, rank)) {
    if (leaveOut?.has(key)) continue;
    const at = shown(level);
    if (at === 0) continue;
    total++;
    byLevel.set(at, (byLevel.get(at) ?? 0) + 1);
  }
  return { total, byLevel };
}

/** The reader's words in a loaded language, counted as every screen counts them (see the top of this file). */
export function savedWordCount(language: string, config: LevelConfig): WordCount {
  const names = correctionsFor(language)?.names;
  return countWords(
    vocabulary.saved(language),
    (word) => vocabulary.levelWord(language, word),
    levelOrder,
    (level) => displayLevel(config, level),
    names && names.length > 0 ? new Set(names) : undefined,
  );
}

/** How many words a language's rows are, as savedWordCount counts them: for rows that are not loaded (a backup's). */
export function rowsWordCount(language: string, rows: readonly WordLevel[]): number {
  const names = correctionsFor(language)?.names;
  return countWords(rows, (word) => vocabulary.levelWord(language, word), levelOrder, undefined, names && names.length > 0 ? new Set(names) : undefined).total;
}
