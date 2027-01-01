/**
 * What the reading page's parts all need to know: the language read in, the section shown, the reading screen it is
 * shown in, and which move through the book is the latest. It is changed only through the functions here, so that
 * whoever asks "who closes this?" or "who takes the screen away?" finds every answer in one list (reader.ts calls them).
 */
import { stopGlide } from '../glide';
import { signal, type ReadonlySignal } from '@preact/signals-core';
import type { Section } from '../types';
import type { RowFrame } from './chapter-rows';
import type { Arrival } from './place-host';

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

export interface OpenSection {
  readonly language: string;
  /** Null when no section has been shown since the book was opened. */
  readonly shown: ShownSection | null;
  /** Null while the reading screen is not on the page. */
  readonly screen: ReadingScreen | null;
  /** Counts the moves that are not reading on (see Reader.jumps). */
  readonly jumps: ReadonlySignal<number>;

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

export function createOpenSection(): OpenSection {
  let language = '';
  let shown: ShownSection | null = null;
  let screen: ReadingScreen | null = null;
  let latest = 0;
  let readingOn = false;
  const jumps = signal(0);

  return {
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
