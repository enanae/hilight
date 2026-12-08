/**
 * Saved words that the same-word rule makes one word ("don’t" and "don't", Arabic كَتَبَ and كتب) are kept under one
 * spelling: the key's, with the capital a saved dictionary form has kept (spellingKeyOf in src/text/word-key.ts).
 * Where several spellings have a level, the one the reader set last wins (one with a date), else the one further
 * along, as when the forms of one word meet at its dictionary form (vocabulary.ts, consolidate).
 */
import { spellingKeyOf } from '../text/word-key';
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

/** A row under the key, with the given level and date. */
function joinedRow<L extends Level>(word: string, level: L, changed: number | undefined): DatedLevel<L> {
  return changed === undefined ? { word, level } : { word, level, changed };
}

/**
 * The rows with every word under its key, one row per word: rows of an older backup, or of a device that saved
 * several spellings. The row kept takes the newest date of the rows joined to it.
 */
export function withWordKeys<L extends Level>(rows: readonly DatedLevel<L>[], language: string, rank: (level: Level) => number): DatedLevel<L>[] {
  const groups = new Map<string, DatedLevel<L>[]>();
  for (const row of rows) {
    const word = spellingKeyOf(row.word, language);
    const group = groups.get(word);
    if (group) group.push(row);
    else groups.set(word, [row]);
  }
  return [...groups].map(([word, group]) => (group.length === 1 && group[0]!.word === word ? group[0]! : joinedRow(word, keptLevel(group, rank).level, newestDate(group))));
}

/** One word saved under other spellings than its key: what its rows become. */
export interface WordJoin {
  /** The key the word is kept under. */
  word: string;
  /** The saved spellings that are not the key, which lose their rows. */
  from: string[];
  /** The row kept under the key. */
  row: DatedLevel;
  /** The spelling whose level was kept. */
  keptFrom: string;
}

/** The saved words that are not their own key, each joined to its key (saved or not). */
export function wordJoins(saved: readonly DatedLevel[], language: string, rank: (level: Level) => number): WordJoin[] {
  const byWord = new Map(saved.map((row) => [row.word, row]));
  const groups = new Map<string, string[]>();
  for (const { word } of saved) {
    const key = spellingKeyOf(word, language);
    if (key === word) continue;
    const group = groups.get(key);
    if (group) group.push(word);
    else groups.set(key, [word]);
  }
  return [...groups].map(([word, from]) => {
    const rows = [...(byWord.has(word) ? [byWord.get(word)!] : []), ...from.map((w) => byWord.get(w)!)];
    const kept = keptLevel(rows, rank);
    return { word, from, row: joinedRow(word, kept.level, newestDate(rows)), keptFrom: kept.word };
  });
}
