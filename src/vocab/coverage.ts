/**
 * How much of a book's text the reader knows: the share of its running words
 * (each occurrence counted) at each level, for the vocabulary panel's band.
 */
import { displayLevel, type LevelConfig } from '../levels/config';
import { KNOWN, type Level } from '../types';

export interface Coverage {
  /** Every running word counted, but those on levels off the path. */
  total: number;
  /** The running words at each level, in the configuration's order; every level is listed, with 0 when it has none. */
  shares: { level: Level; words: number }[];
}

/** The book's running words by level, from each word's count (book-scan.ts) and its level now. */
/** `aside`: levels off the path (levels/path.ts), whose words are left out. */
export function bookCoverage(counts: ReadonlyMap<string, number>, levelOf: (word: string) => Level, config: LevelConfig, aside: ReadonlySet<Level> = new Set()): Coverage {
  return new CoverageTally(counts, levelOf, config, aside).coverage();
}

/**
 * A book's running words by level, kept up to date a few words at a time: `recount` looks again only at the words
 * whose levels may have changed, so that marking a word costs as much as that word, not the whole book (the top strip
 * follows every mark). Counted by the one rule bookCoverage counts by.
 */
export class CoverageTally {
  /** Each counted word's level as last looked at (its display level). */
  private readonly levelsNow = new Map<string, Level>();
  private readonly byLevel = new Map<Level, number>();
  private total = 0;

  constructor(
    private readonly counts: ReadonlyMap<string, number>,
    private readonly levelOf: (word: string) => Level,
    private readonly config: LevelConfig,
    private readonly aside: ReadonlySet<Level> = new Set(),
  ) {
    for (const [word, count] of counts) this.add(word, count);
  }

  /** Look again at these words' levels; words not in the book are passed over. Whether any count changed. */
  recount(words: Iterable<string>): boolean {
    let changed = false;
    for (const word of words) {
      const count = this.counts.get(word);
      if (count === undefined) continue;
      const was = this.levelsNow.get(word)!;
      const level = displayLevel(this.config, this.levelOf(word));
      if (level === was) continue;
      this.remove(count, was);
      this.add(word, count, level);
      changed = true;
    }
    return changed;
  }

  coverage(): Coverage {
    return { total: this.total, shares: this.config.map((level) => ({ level: level.id, words: this.byLevel.get(level.id) ?? 0 })) };
  }

  private add(word: string, count: number, level: Level = displayLevel(this.config, this.levelOf(word))): void {
    this.levelsNow.set(word, level);
    if (this.aside.has(level)) return;
    this.byLevel.set(level, (this.byLevel.get(level) ?? 0) + count);
    this.total += count;
  }

  private remove(count: number, level: Level): void {
    if (this.aside.has(level)) return;
    this.byLevel.set(level, (this.byLevel.get(level) ?? 0) - count);
    this.total -= count;
  }
}

/** The share of running words that are known, 0..1; 0 for an empty book. */
export function knownShare(coverage: Coverage): number {
  if (coverage.total === 0) return 0;
  return (coverage.shares.find((share) => share.level === KNOWN)?.words ?? 0) / coverage.total;
}
