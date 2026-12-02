/**
 * How much of a book's text the reader knows: the share of its running words
 * (each occurrence counted) at each level, for the vocabulary panel's band.
 */
import { displayLevel, type LevelConfig } from '../levels/config';
import { KNOWN, type Level } from '../types';

/** Where reading gets comfortable: the share of known running words that the band marks. */
export const COMFORT_MARKS = [0.95, 0.98] as const;

export interface Coverage {
  /** Every running word counted, but those on levels off the path. */
  total: number;
  /** The running words at each level, in the configuration's order; every level is listed, with 0 when it has none. */
  shares: { level: Level; words: number }[];
}

/** The book's running words by level, from each word's count (book-scan.ts) and its level now. */
/** `aside`: levels off the path (levels/path.ts), whose words are left out. */
export function bookCoverage(counts: ReadonlyMap<string, number>, levelOf: (word: string) => Level, config: LevelConfig, aside: ReadonlySet<Level> = new Set()): Coverage {
  const byLevel = new Map<Level, number>();
  let total = 0;
  for (const [word, count] of counts) {
    const level = displayLevel(config, levelOf(word));
    if (aside.has(level)) continue;
    byLevel.set(level, (byLevel.get(level) ?? 0) + count);
    total += count;
  }
  return { total, shares: config.map((level) => ({ level: level.id, words: byLevel.get(level.id) ?? 0 })) };
}

/** The share of running words that are known, 0..1; 0 for an empty book. */
export function knownShare(coverage: Coverage): number {
  if (coverage.total === 0) return 0;
  return (coverage.shares.find((share) => share.level === KNOWN)?.words ?? 0) / coverage.total;
}
