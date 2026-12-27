/**
 * The part of the shown section that is on screen (parts.ts), as the reader reads on through it: its label, and how many
 * of its words are at each level. A section that is not divided by the book's contents is one part.
 */
import { signal, untracked, type ReadonlySignal } from '@preact/signals-core';
import { displayLevel, type LevelConfig } from '../levels/config';
import { isVocabularySpan, wordSpans } from './highlighter';
import { sectionParts } from './parts';
import type { SectionWords } from './section-word-index';
import type { Level } from '../types';
import { createWordTally } from './word-tally';

/** Different words by the level they are shown as (see displayLevel): every configured level's id, 0 when it has none. */
export type WordCounts = Readonly<Partial<Record<Level, number>>>;

type PartEntry = Parameters<typeof sectionParts>[2][number];

interface Options {
  /** The shown section's text, or null when none is shown. */
  content: () => HTMLElement | null;
  /** The entries of the book's contents that point into the shown section. */
  entries: () => PartEntry[];
  levels: () => LevelConfig;
  /** The first word on screen among the section's marked words. */
  firstVisibleWord: (spans: HTMLElement[]) => HTMLElement | null;
  /** The part that holds a word, and the words of a part (section-word-index.ts). */
  partOf: (span: HTMLElement) => number;
  partSpans: (index: number) => HTMLElement[];
  /** The level of a printed word. */
  levelOf(word: string): number;
  /** The dictionary word a printed word counts as. */
  countsAs: (word: string) => string;
  /** The spans of a printed word. */
  spansOf: (word: string) => readonly HTMLElement[] | undefined;
}

export interface ShownPart {
  readonly counts: ReadonlySignal<WordCounts>;
  readonly label: ReadonlySignal<string | null>;
  readonly fragment: ReadonlySignal<string | null | undefined>;
  /** The shown section's word spans in document order, and its parts as ranges of them; a new object with new spans. */
  words(): SectionWords;
  /** The part last found on screen; -1 before one was looked for. */
  index(): number;
  /** The part on screen now. */
  onScreen(): number;
  /** Find the shown section's words and parts, then the part on screen. */
  divide(): void;
  /** Follow the first word on screen into its part. */
  update(): void;
  countWords(): void;
  countChanged(changed: readonly string[]): void;
  /** The section's words are being marked: nothing is counted yet, and a section of one part has its label at once. */
  marking(parts: readonly { label: string | null }[]): void;
  /** Drop what was found from the spans. */
  forget(): void;
  /** No book is open. */
  clear(): void;
}

/** Every configured level at 0. */
function noCounts(levels: LevelConfig): WordCounts {
  return Object.fromEntries(levels.map((level) => [level.id, 0]));
}

export function createShownPart({ content, entries, levels, firstVisibleWord, partOf, partSpans, levelOf, countsAs, spansOf }: Options): ShownPart {
  const counts = signal<WordCounts>(noCounts(levels()));
  const label = signal<string | null>(null);
  const fragment = signal<string | null | undefined>(undefined);
  let words: SectionWords = { spans: [], parts: [] };
  let index = 0;
  /** The counts of the part shown, kept to count again only what a mark changed. */
  const tally = createWordTally();

  function divide(): void {
    const text = content();
    const spans = text ? wordSpans(text) : [];
    words = { spans, parts: text ? sectionParts(text, spans, entries()) : [] };
    index = -1;
    update();
  }

  /** The part that holds the first word on screen. With no word on screen (a full-page picture) the part stays, or is the last one when every word is above the screen. */
  function onScreen(): number {
    if (words.parts.length <= 1) return 0;
    const first = firstVisibleWord(words.spans);
    if (first) return partOf(first);
    return words.spans.length > 0 ? words.parts.length - 1 : Math.max(0, index);
  }

  /** Relabels and counts again only when the part changed. */
  function update(): void {
    const now = onScreen();
    if (now === index) return;
    index = now;
    label.value = words.parts[now]?.label ?? null;
    fragment.value = words.parts.length > 1 ? words.parts[now]?.fragment : undefined;
    countWords();
  }

  /**
   * Count each word once, however often and in whatever form it appears: marking one word moves a count by one (fix
   * story S10), and the forms of a dictionary word count as that word, as the vocabulary panel's rows do (word-tally.ts).
   */
  function countWords(): void {
    const config = untracked(levels);
    if (!content()) return void (counts.value = noCounts(config));
    // The word in focus can wear another word's level while its panel is open, and is painted after the count
    // (src/app/context-word.ts): its own level counts. A mark on such a word left the count as it was (27 Dec 2026).
    const levelOfSpan = ({ dataset: { follows, word, level } }: HTMLElement) => (follows !== undefined && word ? levelOf(word) : Number(level) || 0);
    const shownOf = (span: HTMLElement) => displayLevel(config, levelOfSpan(span));
    counts.value = tally.all({ source: [words.spans, index], spans: partSpans(index), keyOf: countsAs, counts: isVocabularySpan, shownOf, empty: () => noCounts(config) });
  }

  /** Count again only the words a mark changed, once their spans show it; everything when that cannot be done. */
  function countChanged(changed: readonly string[]): void {
    const again = content() ? tally.again([words.spans, index], changed, spansOf) : null;
    if (again) counts.value = again;
    else countWords();
  }

  function forget(): void {
    words = { spans: [], parts: [] };
    index = -1;
  }

  /** Nothing counted, and no part told yet but by its label. */
  function untold(name: string | null): void {
    counts.value = noCounts(untracked(levels));
    label.value = name;
    fragment.value = undefined;
  }

  return {
    counts,
    label,
    fragment,
    words: () => words,
    index: () => index,
    onScreen,
    divide,
    update,
    countWords,
    countChanged,
    marking: (parts) => untold(parts.length === 1 ? (parts[0]?.label ?? null) : null),
    forget,
    clear() {
      index = 0;
      untold(null);
    },
  };
}
