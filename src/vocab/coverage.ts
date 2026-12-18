/**
 * How much of a book's text the reader knows: the share of its running words
 * (each occurrence counted) at each level, for the vocabulary panel's band.
 */
import { displayLevel, levelRank, type LevelConfig } from '../levels/config';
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
 * Where a book's words stand inside saved phrases (src/phrases/book-cover.ts): for each word, how many of its
 * occurrences fall inside each saved phrase found in the text, by the phrase's id; and each phrase's level now.
 */
export interface PhraseCover {
  inside: ReadonlyMap<string, ReadonlyMap<string, number>>;
  levelOf(phrase: string): Level;
}

/**
 * A book's running words by level, kept up to date a few words at a time: `recount` looks again only at the words
 * whose levels may have changed, so that marking a word costs as much as that word, not the whole book (the top strip
 * follows every mark). Counted by the one rule bookCoverage counts by. With `phrases`, an occurrence inside a saved
 * phrase counts at the phrase's level where that is further along than the word's own, as the page draws the phrase
 * over its words: marking a common phrase moves the count as marking a common word does.
 */
export class CoverageTally {
  /** What each counted word adds now: its occurrences at each level (display levels). */
  private readonly adds = new Map<string, [Level, number][]>();
  /** The words inside each phrase, to look at again when the phrase's level changes. */
  private readonly wordsOf = new Map<string, string[]>();
  private readonly byLevel = new Map<Level, number>();
  private total = 0;

  constructor(
    private readonly counts: ReadonlyMap<string, number>,
    private readonly levelOf: (word: string) => Level,
    private readonly config: LevelConfig,
    private readonly aside: ReadonlySet<Level> = new Set(),
    private phrases: PhraseCover | null = null,
    counted = true,
  ) {
    this.indexPhrases();
    if (counted) for (const word of counts.keys()) this.add(word, this.addsOf(word));
  }

  /**
   * The same tally, its words counted a few at a time with `pause()` between them: a long book's first count was one
   * task of 200-300 ms at 4x slower, seconds after the app opened, wherever the reader was (speed budget, 18 Dec).
   */
  static async inSlices(
    counts: ReadonlyMap<string, number>,
    levelOf: (word: string) => Level,
    config: LevelConfig,
    aside: ReadonlySet<Level>,
    phrases: PhraseCover | null,
    pause: () => Promise<void> | void,
  ): Promise<CoverageTally> {
    const tally = new CoverageTally(counts, levelOf, config, aside, phrases, false);
    for (const word of counts.keys()) {
      tally.add(word, tally.addsOf(word));
      const paused = pause();
      if (paused) await paused;
    }
    return tally;
  }

  /**
   * Count with these phrases from now on (the book's saved phrases found again): only the words inside the old or the
   * new ones are looked at again, never the whole book. Whether any count changed.
   */
  setPhrases(phrases: PhraseCover | null): boolean {
    const before = [...(this.phrases?.inside.keys() ?? [])];
    this.phrases = phrases;
    this.wordsOf.clear();
    this.indexPhrases();
    return this.recount([...before, ...(phrases?.inside.keys() ?? [])]);
  }

  private indexPhrases(): void {
    for (const [word, inside] of this.phrases?.inside ?? []) {
      for (const phrase of inside.keys()) {
        const words = this.wordsOf.get(phrase);
        if (words) words.push(word);
        else this.wordsOf.set(phrase, [word]);
      }
    }
  }

  /** Look again at these words' levels; words not in the book are passed over. Whether any count changed. */
  recount(words: Iterable<string>): boolean {
    let changed = false;
    for (const word of words) {
      const was = this.adds.get(word);
      if (!was) continue;
      const now = this.addsOf(word);
      if (sameAdds(was, now)) continue;
      this.remove(was);
      this.add(word, now);
      changed = true;
    }
    return changed;
  }

  /** Look again at the words inside these phrases, after their levels changed. Whether any count changed. */
  recountPhrases(phrases: Iterable<string>): boolean {
    let changed = false;
    for (const phrase of phrases) if (this.recount(this.wordsOf.get(phrase) ?? [])) changed = true;
    return changed;
  }

  coverage(): Coverage {
    return { total: this.total, shares: this.config.map((level) => ({ level: level.id, words: this.byLevel.get(level.id) ?? 0 })) };
  }

  /** A word's occurrences by the level each counts at: its own, or a phrase's it stands in where further along. */
  private addsOf(word: string): [Level, number][] {
    const own = displayLevel(this.config, this.levelOf(word));
    const count = this.counts.get(word) ?? 0;
    const inside = this.phrases?.inside.get(word);
    if (!inside) return [[own, count]];
    const adds: [Level, number][] = [];
    let outside = count;
    for (const [phrase, n] of inside) {
      const taken = Math.min(n, outside);
      outside -= taken;
      const level = displayLevel(this.config, this.phrases!.levelOf(phrase));
      adds.push([levelRank(this.config, level) > levelRank(this.config, own) ? level : own, taken]);
    }
    adds.push([own, outside]);
    return adds;
  }

  private add(word: string, adds: [Level, number][]): void {
    this.adds.set(word, adds);
    for (const [level, count] of adds) {
      if (this.aside.has(level)) continue;
      this.byLevel.set(level, (this.byLevel.get(level) ?? 0) + count);
      this.total += count;
    }
  }

  private remove(adds: [Level, number][]): void {
    for (const [level, count] of adds) {
      if (this.aside.has(level)) continue;
      this.byLevel.set(level, (this.byLevel.get(level) ?? 0) - count);
      this.total -= count;
    }
  }
}

function sameAdds(a: readonly [Level, number][], b: readonly [Level, number][]): boolean {
  return a.length === b.length && a.every(([level, count], i) => b[i]![0] === level && b[i]![1] === count);
}

/** The share of running words that are known, 0..1; 0 for an empty book. */
export function knownShare(coverage: Coverage): number {
  if (coverage.total === 0) return 0;
  return (coverage.shares.find((share) => share.level === KNOWN)?.words ?? 0) / coverage.total;
}
