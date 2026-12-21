/**
 * The words of the part shown, counted by the level they show: each dictionary word once, however often and in
 * whatever form it appears (fix story S10), as the vocabulary panel's rows count them.
 *
 * Counted whole once, and after that only the words a mark changed are counted again. Counting every span of the
 * part after each mark took a phone slowed 4 times 35 to 45 ms of every level pressed in a 14,500-word chapter, and
 * more in a longer one (thread "Remove lag from Next and Previous word", 21 Dec 2026): the work grew with the
 * chapter, not with the mark.
 */
import type { Level } from '../types';

export type Counts = Partial<Record<Level, number>>;

export interface TallyInput {
  /** What the count was taken of (the section's word list, the part): a later count of other things starts again. */
  source: readonly unknown[];
  /** The spans of the part shown, in the text's order. */
  spans: readonly HTMLElement[];
  /** The dictionary word a printed word counts as. */
  keyOf(word: string): string;
  /** Whether the span is a word that can be saved (not a name, a number, a word left out). */
  counts(span: HTMLElement): boolean;
  /** The level a span shows, as counted. */
  shownOf(span: HTMLElement): Level;
  /** A count of 0 for every level, to start from. */
  empty(): Counts;
}

export interface WordTally {
  /** Count every span of the part. */
  all(input: TallyInput): Counts;
  /**
   * Count again only the dictionary words of `words` (printed words whose level changed), with their spans; null when
   * that cannot be done alone (no whole count of `source` yet, or a word now counts as another dictionary word):
   * count all then.
   */
  again(source: readonly unknown[], words: readonly string[], spansOf: (word: string) => readonly HTMLElement[] | undefined): Counts | null;
}

export function createWordTally(): WordTally {
  let last: TallyInput | null = null;
  let counts: Counts = {};
  /** The level each dictionary word counts at. */
  let levelOfKey = new Map<string, Level>();
  /** The dictionary word each printed word was counted as, and the printed words of each dictionary word. */
  let keyOfWord = new Map<string, string>();
  let wordsOfKey = new Map<string, string[]>();
  /** The spans of the part, when it is not the whole chapter (a span outside it is not counted). */
  let inPart: Set<HTMLElement> | null = null;

  const add = (level: Level, by: number) => {
    counts = { ...counts, [level]: (counts[level] ?? 0) + by };
  };

  return {
    all(input) {
      last = input;
      counts = input.empty();
      levelOfKey = new Map();
      keyOfWord = new Map();
      wordsOfKey = new Map();
      inPart = new Set(input.spans);
      for (const span of input.spans) {
        const word = span.dataset.word;
        if (!word) continue;
        let key = keyOfWord.get(word);
        if (key === undefined) {
          key = input.keyOf(word);
          keyOfWord.set(word, key);
          const words = wordsOfKey.get(key);
          if (words) words.push(word);
          else wordsOfKey.set(key, [word]);
        }
        if (levelOfKey.has(key) || !input.counts(span)) continue;
        const shown = input.shownOf(span);
        levelOfKey.set(key, shown);
        counts[shown] = (counts[shown] ?? 0) + 1;
      }
      counts = { ...counts };
      return counts;
    },
    again(source, words, spansOf) {
      const input = last;
      if (!input || !inPart || !sameSource(input.source, source)) return null;
      const keys = new Set<string>();
      for (const word of words) {
        const was = keyOfWord.get(word);
        // A word not counted before, or counted as another dictionary word now: the groups changed.
        if (was === undefined) {
          if (spansOf(word)?.some((span) => inPart!.has(span))) return null;
          continue;
        }
        if (input.keyOf(word) !== was) return null;
        keys.add(was);
      }
      for (const key of keys) {
        let shown: Level | undefined;
        // The first span of the dictionary word's printed words that counts, as the whole count takes it.
        let first: HTMLElement | null = null;
        for (const word of wordsOfKey.get(key) ?? []) {
          // A word's spans are in the text's order: its first that counts is enough.
          const span = spansOf(word)?.find((each) => inPart!.has(each) && input.counts(each));
          if (span && (!first || first.compareDocumentPosition(span) & Node.DOCUMENT_POSITION_PRECEDING)) first = span;
        }
        if (first) shown = input.shownOf(first);
        const before = levelOfKey.get(key);
        if (before === shown) continue;
        if (before !== undefined) add(before, -1);
        if (shown === undefined) levelOfKey.delete(key);
        else {
          levelOfKey.set(key, shown);
          add(shown, 1);
        }
      }
      return counts;
    },
  };
}

function sameSource(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((each, i) => each === b[i]);
}
