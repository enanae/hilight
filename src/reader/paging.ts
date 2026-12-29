/**
 * Turning the pages of the shown section: a screen at a time in text that scrolls, whole pages in vertical text
 * (vertical-pages.ts), and on into the section beside it past either end.
 */
import { stopGlide } from '../glide';
import { scrollAxis, smoothScroll } from './axis';
import { notePageTurn } from './page-turns';
import { showsSpread } from './screen-shape';
import { startVerticalPages, type VerticalPages } from './vertical-pages';

/** How much of the screen just read stays on the next one, in px. */
const SCREEN_OVERLAP_PX = 40;
/** Scroll positions this close to an end count as at the end. */
const END_SLACK_PX = 5;

interface Options {
  /** The reading screen while one is shown. */
  shown: () => { scroller: HTMLElement; host: HTMLElement } | null;
  vertical: () => boolean;
  /** Whether the text is laid out: not while the page is hidden (or in jsdom). */
  laidOut: () => boolean;
  /** The words of the shown section, and the first of them on screen. */
  words: () => readonly HTMLElement[];
  firstWord: () => HTMLElement | null;
  /** The word in focus (an open word's panel). */
  inFocus?: () => HTMLElement | null;
  /** How much of the screen's end is covered, in px. */
  coveredAtEnd?: (scroller: HTMLElement) => number;
  /** Another vertical page is shown. */
  onPage: () => void;
  /** Read on into the section after or before the shown one. */
  toNextSection: () => Promise<void>;
  toPreviousSection: () => Promise<void>;
}

export interface Paging {
  /** The whole pages of vertical text (story VR7), while shown. */
  verticalPages(): VerticalPages | null;
  /** Start or stop the whole pages of vertical text, as the shown text now runs. */
  apply(): void;
  /** The reading screen changed its shape or is shown again. */
  start(): void;
  stop(): void;
  forward(): Promise<void>;
  back(): Promise<void>;
}

export function createPaging({ shown, vertical, laidOut, words, firstWord, inFocus, coveredAtEnd, onPage, toNextSection, toPreviousSection }: Options): Paging {
  let pages: VerticalPages | null = null;
  const verticalPages = () => pages;

  function stop(): void {
    pages?.stop();
    pages = null;
  }

  /** Vertical text turns whole pages (story VR7): one on a phone, two side by side wider (VR11). */
  function apply(): void {
    const screen = shown();
    // Pages are measured from the laid-out text: none while the page is hidden (or in jsdom); the next section's
    // layout starts them.
    if (!screen || !vertical() || !laidOut()) return stop();
    pages ??= startVerticalPages(screen.scroller, {
      root: () => shown()?.host.shadowRoot ?? null,
      ...(inFocus && { inFocus }),
      words,
      firstWord,
      onPage,
      // Wider than a phone, two pages side by side (story VR11).
      spread: showsSpread,
    });
  }

  return {
    verticalPages,
    apply,
    start() {
      if (pages || !vertical()) return;
      apply();
      verticalPages()?.measure();
    },
    stop,

    async forward() {
      notePageTurn();
      stopGlide();
      if (pages) {
        if (!pages.forward()) await toNextSection();
        return;
      }
      const scroller = shown()?.scroller;
      const axis = scrollAxis(vertical());
      if (scroller && axis.offset(scroller) < axis.range(scroller) - END_SLACK_PX) {
        axis.scrollBy(scroller, axis.screen(scroller) - SCREEN_OVERLAP_PX - (coveredAtEnd?.(scroller) ?? 0), smoothScroll());
      } else {
        await toNextSection();
      }
    },

    async back() {
      notePageTurn();
      stopGlide();
      if (pages) {
        if (!pages.back()) await toPreviousSection();
        return;
      }
      const scroller = shown()?.scroller;
      const axis = scrollAxis(vertical());
      if (scroller && axis.offset(scroller) > END_SLACK_PX) {
        axis.scrollBy(scroller, -(axis.screen(scroller) - SCREEN_OVERLAP_PX), smoothScroll());
      } else {
        await toPreviousSection();
      }
    },
  };
}
