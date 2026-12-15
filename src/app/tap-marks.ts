/**
 * What a finger's tap on a word does when a tap marks (story QM3, study 2B): an unmarked word goes to the first level
 * after Unknown, a word at any level between Unknown and Known goes to Known, and a tap on a Known word opens its
 * definition. No tap sends a word back to Unknown. A mouse click keeps its own rule (QM7, level-order.ts).
 */
import { levelRank, type LevelConfig } from '../levels/config';
import { nextOnPath } from '../levels/path';
import { UNKNOWN, type Level } from '../types';

export type TapResult = { level: Level } | 'definition';

export function tapResult(levels: LevelConfig, offPath: ReadonlySet<Level>, current: number): TapResult {
  const rank = levelRank(levels, current);
  const known = levels.length - 1;
  if (rank >= known) return 'definition';
  if (rank <= 0) return { level: nextOnPath(levels, offPath, UNKNOWN) };
  return { level: levels[known]!.id };
}

/** Whether a tap from this level gave the word its first level: the word then waits for its own level (QM4). */
export function isFirstMark(levels: LevelConfig, before: number): boolean {
  return levelRank(levels, before) <= 0;
}
