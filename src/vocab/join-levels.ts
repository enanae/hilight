/**
 * The one level a word and its printed forms get when they have rows of their own and are found to be one word:
 * the level the reader set last, else the one further along in the reader's order. vocabulary.ts decides when to join
 * and saves the result.
 */
import type { Level, LevelMerge } from '../types';

export interface JoinedLevel {
  level: Level;
  /** The newest date among the rows, or undefined when none has one. */
  changed: number | undefined;
  /** What to tell the reader, with the level an undo gives back; null when every row had the same level. */
  merge: LevelMerge | null;
}

interface Row {
  level: Level;
  /** When the level was set, 0 when that is not known. */
  at: number;
}

/**
 * A level the reader set (it has a date) is never overruled by one nobody set: the newest set one wins (story KW2;
 * "further along" undid marks the reader had just lowered, R20 L2). Only where none was set does the level further
 * along win.
 */
function winnerOf(rows: readonly Row[], rank: (level: Level) => number): Row {
  const set = rows.filter(({ at }) => at > 0);
  if (set.length > 0) return set.reduce((newest, row) => (row.at > newest.at ? row : newest));
  return rows.reduce((furthest, row) => (rank(row.level) > rank(furthest.level) ? row : furthest));
}

/**
 * What an undo gives back after the levels of one word's forms met at `kept`: the other level set last, else (none has a
 * date) the least far along, else any other. At least one of the rows has another level than `kept`.
 */
function levelToGiveBack(rows: readonly Row[], kept: Level, rank: (level: Level) => number): { earlier: Level; earlierAt: number } {
  const others = rows.filter(({ level }) => level !== kept);
  const last = others.reduce((latest, row) => (row.at > latest.at ? row : latest));
  if (last.at > 0) return { earlier: last.level, earlierAt: last.at };
  const least = rows.reduce((lowest, row) => (rank(row.level) < rank(lowest.level) ? row : lowest));
  return { earlier: rank(least.level) !== rank(kept) ? least.level : others[0]!.level, earlierAt: 0 };
}

/** Joins `word` (its dictionary form, which may have no row) and `forms` (which all have one). Only reads `levels` and `dates`. */
export function joinLevels(word: string, forms: string[], levels: ReadonlyMap<string, Level>, dates: ReadonlyMap<string, number>, rank: (level: Level) => number): JoinedLevel {
  const rows: Row[] = [word, ...forms].filter((form) => levels.has(form)).map((form) => ({ level: levels.get(form)!, at: dates.get(form) ?? 0 }));
  const { level, at } = winnerOf(rows, rank);
  const newest = Math.max(...[word, ...forms].map((form) => dates.get(form) ?? 0));
  const changed = newest > 0 ? newest : undefined;
  if (rows.every((row) => row.level === level)) return { level, changed, merge: null };
  const { earlier, earlierAt } = levelToGiveBack(rows, level, rank);
  return { level, changed, merge: { word, level, earlier, ...(earlierAt > 0 && { earlierChanged: earlierAt }), forms, kept: at > 0 ? 'set' : 'further' } };
}
