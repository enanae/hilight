/**
 * Saved words that differ only in their apostrophe ("don’t" and "don't", see src/text/apostrophes.ts) are one word,
 * kept under the straight '. Where both spellings have a level, the one the reader set last wins (one with a date),
 * else the one further along, as when the forms of one word meet at its dictionary form (vocabulary.ts, consolidate).
 */
import { hasTypographicApostrophe, straightApostrophes } from '../text/apostrophes';
import type { Level } from '../types';

export interface DatedLevel<L extends Level = Level> {
  word: string;
  level: L;
  /** When the level was last set (ms since 1970), where that is known. */
  changed?: number;
}

/** Of the levels of one word, the one kept: the newest with a date, else the one further along. */
export function keptLevel<T extends DatedLevel>(rows: readonly T[], rank: (level: Level) => number): T {
  let kept = rows[0]!;
  for (const row of rows) if (rank(row.level) > rank(kept.level)) kept = row;
  let newest = -1;
  for (const row of rows) {
    if (row.changed !== undefined && row.changed > newest) {
      newest = row.changed;
      kept = row;
    }
  }
  return kept;
}

/** The newest date of the rows, if any has one. */
function newestDate(rows: readonly DatedLevel[]): number | undefined {
  const dates = rows.flatMap((row) => (row.changed === undefined ? [] : [row.changed]));
  return dates.length > 0 ? Math.max(...dates) : undefined;
}

/** A row under the straight spelling, with the given level and date. */
function joinedRow<L extends Level>(word: string, level: L, changed: number | undefined): DatedLevel<L> {
  return changed === undefined ? { word, level } : { word, level, changed };
}

/**
 * The rows with every word under its straight spelling, one row per word: rows of an older backup, or of a device
 * that saved both spellings. The row kept takes the newest date of the rows joined to it.
 */
export function withStraightApostrophes<L extends Level>(rows: readonly DatedLevel<L>[], rank: (level: Level) => number): DatedLevel<L>[] {
  const groups = new Map<string, DatedLevel<L>[]>();
  for (const row of rows) {
    const word = straightApostrophes(row.word);
    const group = groups.get(word);
    if (group) group.push(row);
    else groups.set(word, [row]);
  }
  return [...groups].map(([word, group]) => (group.length === 1 && group[0]!.word === word ? group[0]! : joinedRow(word, keptLevel(group, rank).level, newestDate(group))));
}

/** One word saved under other apostrophes: what its rows become. */
export interface ApostropheJoin {
  /** The straight spelling the word is kept under. */
  word: string;
  /** The saved spellings with another apostrophe, which lose their rows. */
  from: string[];
  /** The row kept under the straight spelling. */
  row: DatedLevel;
  /** The spelling whose level was kept. */
  keptFrom: string;
}

/** The saved words with another apostrophe than ', each joined to its straight spelling (saved or not). */
export function apostropheJoins(saved: readonly DatedLevel[], rank: (level: Level) => number): ApostropheJoin[] {
  const byWord = new Map(saved.map((row) => [row.word, row]));
  const groups = new Map<string, string[]>();
  for (const { word } of saved) {
    if (!hasTypographicApostrophe(word)) continue;
    const straight = straightApostrophes(word);
    const group = groups.get(straight);
    if (group) group.push(word);
    else groups.set(straight, [word]);
  }
  return [...groups].map(([word, from]) => {
    const rows = [...(byWord.has(word) ? [byWord.get(word)!] : []), ...from.map((w) => byWord.get(w)!)];
    const kept = keptLevel(rows, rank);
    return { word, from, row: joinedRow(word, kept.level, newestDate(rows)), keptFrom: kept.word };
  });
}
