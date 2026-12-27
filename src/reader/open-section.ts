/**
 * What the reading page's parts all need to know: the book, the language read in, the section shown, the reading screen
 * it is shown in, how its text runs, and which move through the book is the latest. Each part is given this whole, so
 * that a part that needs one more of these facts asks here, and not for a function of its own.
 */
import { stopGlide } from '../glide';
import { signal, type ReadonlySignal, type Signal } from '@preact/signals-core';
import type { Book, Section } from '../types';
import type { RowFrame } from './chapter-rows';
import type { FarText } from './far-text';
import type { Part } from './parts';
import type { Arrival } from './place-host';
import type { SlicedJob } from './slices';
import type { VerticalPages } from './vertical-pages';

/** The elements the text is read in: the section's view, the rows around it, and what scrolls them. */
export interface ReadingScreen extends RowFrame {
  readonly scroller: HTMLElement;
}

export interface ShownSection {
  readonly section: Section;
  /** Where in the section the reader arrived, or was when the reading screen was taken away. */
  readonly arrival: Arrival;
  /** Shown a frame after it is read, laid out as it comes near the screen, and marked in slices (see LONG_SECTION_SIZE). */
  readonly long: boolean;
}

/** The shown section's word spans in text order, and the parts they fall into. */
export interface SectionWords {
  spans: HTMLElement[];
  parts: Part[];
}

/** What the app reads of the open book without the reader's code: signals of its own that the reader sets (what-is-open.ts). */
export interface ShownIn {
  book?: Signal<Book | null>;
  vertical?: Signal<boolean>;
  rtl?: Signal<boolean>;
  marking?: Signal<boolean>;
}

export interface OpenSection {
  /** The open book. Set by reader.ts. */
  readonly book: Signal<Book | null>;
  /** The number of the section shown. Set as a move ends (section-moves.ts). */
  readonly sectionIndex: Signal<number>;
  /** A section is being loaded. Set by section-moves.ts. */
  readonly busy: Signal<boolean>;
  /** The section's words are being marked. Set by marked-words.ts. */
  readonly marking: Signal<boolean>;
  /** How much of the section's words are marked, 0 to 1. */
  readonly markProgress: Signal<number>;
  /** Goes up when the page changes size: what counts pages works them out again. */
  readonly pagesChanged: Signal<number>;
  /** Characters of text in each section of the book, once measured (text-lengths.ts). */
  readonly sectionLengths: Signal<readonly number[] | null>;
  /** How far through the book the reader is, 0 to 1; null until the sections are measured. Set by book-progress.ts. */
  readonly progress: Signal<number | null>;
  /** Whether the text runs from top to bottom, and whether its lines run from right to left. Set by draw-section.ts. */
  readonly vertical: Signal<boolean>;
  readonly rtl: Signal<boolean>;
  readonly language: string;
  /** Null when no section has been shown since the book was opened. */
  readonly shown: ShownSection | null;
  /** Null while the reading screen is not on the page. */
  readonly screen: ReadingScreen | null;
  /** Counts the moves that are not reading on (see Reader.jumps). */
  readonly jumps: ReadonlySignal<number>;

  /** The words found in the shown section once it is marked, a new object each time; none before (shown-part.ts sets it). */
  words: SectionWords;
  /** The words still being wrapped in spans, a slice at a time: until it ends, the page can hold others than `words` (section-marking.ts sets it). */
  markJob: SlicedJob | null;
  /** Every word span of the shown section marked so far, by its word: filled as they are made (section-marking.ts). */
  spansByWord: Map<string, HTMLElement[]>;
  /** The word last tapped, or last open in the word panel: the arrows start there. Null once the words are drawn again. */
  lastUsedWord: HTMLElement | null;
  /** The shown long section's paragraphs far from the screen, left out of the layout (long-layout.ts sets it). */
  farText: FarText | null;
  /** The whole pages of vertical text, while it is shown in them (vertical-layout.ts sets it). */
  verticalPages: VerticalPages | null;

  readIn(language: string): void;
  show(section: ShownSection): void;
  /** The section is shown from this place when the reading screen comes back. */
  returnAt(arrival: Arrival): void;
  /** No section is shown any more, and one still being loaded is dropped. */
  close(): void;
  screenAdded(screen: ReadingScreen): void;
  screenRemoved(): void;

  /** A move to another section has begun: returns its number, by which isLatest tells whether another began since. */
  beginMove(): number;
  /** The number of the latest move. */
  latestMove(): number;
  /** Whether no other move began, and the book was not closed, since this one: a section that is loaded late is dropped. */
  isLatest(move: number): boolean;

  /** The reader moved. It counts as a jump, unless it is within readOn. */
  jumped(): void;
  /** Runs a move by which the reader reads on into the next section (paging past the end, "Go on to"): not a jump. */
  readOn<T>(move: () => T): T;
}

export function createOpenSection({ book, vertical, rtl, marking }: ShownIn = {}): OpenSection {
  let language = '';
  let shown: ShownSection | null = null;
  let screen: ReadingScreen | null = null;
  let latest = 0;
  let readingOn = false;
  const jumps = signal(0);

  return {
    book: book ?? signal<Book | null>(null),
    sectionIndex: signal(0),
    busy: signal(false),
    marking: marking ?? signal(false),
    markProgress: signal(1),
    pagesChanged: signal(0),
    sectionLengths: signal<readonly number[] | null>(null),
    progress: signal<number | null>(null),
    vertical: vertical ?? signal(false),
    rtl: rtl ?? signal(false),
    get language() {
      return language;
    },
    get shown() {
      return shown;
    },
    get screen() {
      return screen;
    },
    jumps,
    words: { spans: [], parts: [] },
    markJob: null,
    spansByWord: new Map(),
    lastUsedWord: null,
    farText: null,
    verticalPages: null,

    readIn(next) {
      language = next;
    },
    show(section) {
      shown = section;
    },
    returnAt(arrival) {
      if (shown) shown = { ...shown, arrival };
    },
    close() {
      latest++;
      shown = null;
    },
    screenAdded(added) {
      screen = added;
    },
    screenRemoved() {
      screen = null;
    },

    beginMove: () => ++latest,
    latestMove: () => latest,
    isLatest: (move) => move === latest,

    jumped() {
      stopGlide();
      if (!readingOn) jumps.value++;
    },
    readOn(move) {
      readingOn = true;
      try {
        return move();
      } finally {
        readingOn = false;
      }
    },
  };
}
