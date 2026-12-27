/**
 * The part of the shown section that is on screen (parts.ts), as the reader reads on through it: its label, and how many
 * of its words are at each level. A section that is not divided by the book's contents is one part.
 */
import { signal, untracked, type ReadonlySignal } from '@preact/signals-core';
import { displayLevel, type LevelConfig } from '../levels/config';
import { isVocabularySpan, wordSpans } from './highlighter';
import type { OpenSection } from './open-section';
import { entriesIn, sectionParts } from './parts';
import type { SectionWordIndex } from './section-word-index';
import type { Level } from '../types';
import { createWordTally } from './word-tally';

/** Different words by the level they are shown as (see displayLevel): every configured level's id, 0 when it has none. */
export type WordCounts = Readonly<Partial<Record<Level, number>>>;

interface Options {
  open: OpenSection;
  index: Pick<SectionWordIndex, 'partOf' | 'partSpans'>;
  levels: () => LevelConfig;
  /** The first word on screen among the section's marked words. */
  firstMarkedWord: () => HTMLElement | null;
  /** The dictionary word a printed word counts as. */
  countsAs: (word: string) => string;
  /** The spans of a printed word. */
  spansOf: (word: string) => readonly HTMLElement[] | undefined;
}

export interface ShownPart {
  readonly counts: ReadonlySignal<WordCounts>;
  readonly label: ReadonlySignal<string | null>;
  readonly fragment: ReadonlySignal<string | null | undefined>;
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

export function createShownPart({ open, index: { partOf, partSpans }, levels, firstMarkedWord, countsAs, spansOf }: Options): ShownPart {
  const counts = signal<WordCounts>(noCounts(levels()));
  const label = signal<string | null>(null);
  const fragment = signal<string | null | undefined>(undefined);
  let index = 0;
  /** The counts of the part shown, kept to count again only what a mark changed. */
  const tally = createWordTally();

  function divide(): void {
    const text = open.screen?.view.content;
    const spans = text ? wordSpans(text) : [];
    open.words = { spans, parts: text ? sectionParts(text, spans, entriesIn(open.book.value?.toc ?? [], open.sectionIndex.value)) : [] };
    index = -1;
    update();
  }

  /** The part that holds the first word on screen. With no word on screen (a full-page picture) the part stays, or is the last one when every word is above the screen. */
  function onScreen(): number {
    if (open.words.parts.length <= 1) return 0;
    const first = firstMarkedWord();
    if (first) return partOf(first);
    return open.words.spans.length > 0 ? open.words.parts.length - 1 : Math.max(0, index);
  }

  /** Relabels and counts again only when the part changed. */
  function update(): void {
    const now = onScreen();
    if (now === index) return;
    index = now;
    label.value = open.words.parts[now]?.label ?? null;
    fragment.value = open.words.parts.length > 1 ? open.words.parts[now]?.fragment : undefined;
    countWords();
  }

  /**
   * Count each word once, however often and in whatever form it appears: marking one word moves a count by one (fix
   * story S10), and the forms of a dictionary word count as that word, as the vocabulary panel's rows do (word-tally.ts).
   */
  function countWords(): void {
    const config = untracked(levels);
    if (!open.screen?.view.content) return void (counts.value = noCounts(config));
    const shownOf = (span: HTMLElement) => displayLevel(config, Number(span.dataset.level) || 0);
    counts.value = tally.all({ source: [open.words.spans, index], spans: partSpans(index), keyOf: countsAs, counts: isVocabularySpan, shownOf, empty: () => noCounts(config) });
  }

  /** Count again only the words a mark changed, once their spans show it; everything when that cannot be done. */
  function countChanged(changed: readonly string[]): void {
    const again = open.screen?.view.content ? tally.again([open.words.spans, index], changed, spansOf) : null;
    if (again) counts.value = again;
    else countWords();
  }

  function forget(): void {
    open.words = { spans: [], parts: [] };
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
