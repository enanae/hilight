/**
 * The Unknown words in one part of the shown section: how many there are, which, and marking them all Known ("Mark the
 * rest known" at a chapter's end, and the sorting before it). They are counted from the saved words, not from the
 * levels painted on the page, which can be behind them.
 */
import { KNOWN, type WordLevel } from '../types';
import type { Vocabulary } from '../vocab/vocabulary';
import type { OpenSection } from './open-section';
import type { ShownPart } from './shown-part';
import { frameYield, type SliceOptions } from './slices';
import { markableUnasked, unaskedContextFor, wordsByLevel, type PartWords } from './unasked';

/** Which part: the one on screen (false), the section's last, which its end follows (true), or the part of this number. */
export type WhichPart = boolean | number;

export interface MarkedKnown {
  /** The levels before, to undo with: may hold more rows than `count` (a word's other forms that changed with it). */
  previous: WordLevel[];
  /** How many words at the reader's own levels were left alone. */
  kept: number;
  /** How many different words were marked. */
  count: number;
}

export interface UnknownWords {
  markKnown(which: WhichPart): Promise<MarkedKnown>;
  count(which: WhichPart): Promise<number>;
  /** The words as written on the page's spans. */
  words(which: WhichPart): Promise<Set<string>>;
  /** Whether the app may give this word a level on its own (see unasked.ts). */
  mayMark(span: HTMLElement): boolean;
}

interface Page {
  open: OpenSection;
  part: Pick<ShownPart, 'words' | 'index' | 'update'>;
  partSpans(index: number): HTMLElement[];
  spansByWord(): ReadonlyMap<string, HTMLElement[]>;
  whenMarked(): Promise<void>;
  vocabulary: Pick<Vocabulary, 'level' | 'levelWord' | 'set'> & Partial<Pick<Vocabulary, 'load'>>;
  ordinaryWord(language: string, printed: string): boolean;
  slices?: Pick<SliceOptions, 'budgetMs' | 'yieldTo' | 'now'>;
}

export function createUnknownWords({ open, part, partSpans, spansByWord, whenMarked, vocabulary, ordinaryWord, slices }: Page): UnknownWords {
  const context = () => unaskedContextFor(open.language, ordinaryWord, spansByWord());

  function spansOf(which: WhichPart): HTMLElement[] {
    const { parts } = part.words();
    if (typeof which === 'number') return partSpans(which);
    return partSpans(which ? Math.max(0, parts.length - 1) : part.index());
  }

  /** The words of the part by level, once the marking has ended; null when another section was shown meanwhile. */
  async function find(which: WhichPart): Promise<PartWords | null> {
    if (!open.screen) return null;
    const move = open.latestMove();
    const stale = () => !open.screen || !open.isLatest(move);
    // Counted once the saved words are read: a book shown before that showed every word as unknown (R20 finding L6).
    await vocabulary.load?.(open.language);
    await whenMarked();
    if (stale()) return null;
    part.update();
    const levels = {
      levelWord: (word: string) => vocabulary.levelWord(open.language, word),
      level: (word: string) => vocabulary.level(open.language, word),
    };
    const found = await wordsByLevel(spansOf(which), context(), levels, { ...slices, yieldTo: slices?.yieldTo ?? frameYield(0) });
    return stale() ? null : found;
  }

  return {
    async markKnown(which) {
      const { language } = open;
      const found = await find(which);
      if (!found) return { previous: [], kept: 0, count: 0 };
      const { unknown, kept } = found;
      const previous = unknown.size === 0 ? [] : await vocabulary.set(language, [...unknown].map((word) => ({ word, level: KNOWN })));
      return { previous, kept: kept.size, count: unknown.size };
    },
    count: async (which) => (await find(which))?.unknown.size ?? 0,
    words: async (which) => (await find(which))?.spelled ?? new Set<string>(),
    mayMark: (span) => markableUnasked(span, context()),
  };
}
