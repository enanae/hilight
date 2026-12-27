/**
 * Draws the open section on the page: its text at once and unmarked, in its language and direction, at the place it was
 * opened at, with the chapter buttons around it. The marking of its words follows (section-marking.ts).
 */
import type { ReadonlySignal, Signal } from '@preact/signals-core';
import { isRightToLeft } from '../languages/writing';
import { shownLanguageTag } from '../text/chinese-script';
import type { Book } from '../types';
import type { ChapterRows } from './chapter-rows';
import type { LeadRow } from './lead-row';
import { laysOutLate, type LongLayout } from './long-layout';
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import type { Paging } from './paging';
import type { SectionMarking } from './section-marking';

export interface DrawingHost {
  open: OpenSection;
  book: ReadonlySignal<Book | null>;
  /** Whether the text runs from top to bottom, and whether its lines run from right to left: both are set here. */
  vertical: Signal<boolean>;
  rtl: Signal<boolean>;
  /** The reader's setting for vertical text. The book decides whether it applies. */
  verticalWanted(): boolean;
  paging: Paging;
  long: LongLayout;
  marker: SectionMarking;
  place: PagePlace;
  lead: LeadRow;
  chapterRows: ChapterRows;
  stopMarking(): void;
  updateProgress(): void;
}

/** Characters of text a long section opened at its top shows before the rest is laid out: the screen and the next, at small text on a computer. */
const FIRST_SHOWN_CHARS = 10_000;

/**
 * Runs the text right to left when the book's language is written so. Many Arabic books set no direction of their
 * own (the browser would then lay them out left to right); a section's own dir="ltr" or dir="rtl" still wins.
 */
function setDefaultDirection(content: HTMLElement, language: string): void {
  if (isRightToLeft(language)) content.dir = 'rtl';
  else content.removeAttribute('dir');
}

export function createSectionDrawing({ open, book, vertical, rtl, verticalWanted, paging, long, marker, place, lead, chapterRows, stopMarking, updateProgress }: DrawingHost) {
  /** The book's language, so that a screen reader picks its voice and the browser its fonts and hyphenation. */
  function setLanguage(content: HTMLElement, html: string): void {
    // A Traditional Chinese book is tagged zh-Hant, so that it is drawn in the Traditional face (chinese-script.ts).
    content.lang = shownLanguageTag(open.language, html);
    setDefaultDirection(content, open.language);
  }

  /** The direction of the lines, as the section's first element is drawn. */
  function followDirection(content: HTMLElement): void {
    const first = content.firstElementChild;
    rtl.value = first !== null && getComputedStyle(first).direction === 'rtl';
  }

  /** Lay the host out top to bottom when the setting is on and the open book asks for it; the scroller then scrolls sideways. */
  function applyLayout(): void {
    vertical.value = verticalWanted() && book.value?.vertical === true;
    if (!open.screen) return;
    const { scroller, host } = open.screen;
    // writing-mode on the scroller makes it scroll sideways from the right edge; the host and the shadow root inherit it.
    scroller.style.writingMode = vertical.value ? 'vertical-rl' : '';
    // The scroller's margins in vertical text are in reader-area.css (.epub-scroller[data-writing]): 32 px from the screen's
    // edges on a phone, a block of columns in the middle of the window on a computer (story V5).
    for (const element of [scroller, host]) {
      if (vertical.value) element.dataset.writing = 'vertical-rl';
      else delete element.dataset.writing;
    }
    paging.apply();
  }

  /**
   * Show the section: its text first, unmarked (a word's mark takes no room, so marking moves
   * nothing), at its place; then its words are marked (see markWords).
   */
  function render(): void {
    stopMarking();
    if (open.screen && open.shown) {
      const { view } = open.screen;
      // Read before anything below changes the page: read after the language or the long-section mark changed, it made
      // the browser work out the styles and layout of the whole section still shown (2 s at 4x slower going on from a
      // Chinese chapter of 80,000 characters, 23 Dec 2026).
      const onScreen = place.laidOut();
      applyLayout();
      // Before the section goes in: set after, it made the browser work out the long section's styles a second time.
      setLanguage(view.content, open.shown.section.html);
      long.stop();
      if (open.shown.long && laysOutLate()) view.content.dataset.hlLong = '';
      else delete view.content.dataset.hlLong;
      // A long section opened at its top shows its first screens first; elsewhere its place needs the whole layout.
      const holds = open.shown.arrival === 'top' && open.shown.long && onScreen;
      view.show(open.shown.section, holds ? FIRST_SHOWN_CHARS : undefined);
      // Set before the marking starts, which counts the words once every block is back (see markWords).
      long.shown(holds);
      // A section marked at once is marked before its place is set: words wrapped after it would make the
      // browser's scroll anchoring move the page, and show its scrollbar, which then takes taps at the edge.
      const atOnce = marker.marksAtOnce();
      if (atOnce) marker.markWords();
      followDirection(view.content);
      // Before the position is set: the rows take their room at once (see hideBanners), so the text does not shift afterwards.
      void showBanners();
      place.release();
      place.scrollTo(open.shown.arrival);
      if (!atOnce) marker.markWords();
      // Once the words on screen are marked (a long section marks them first), the first of them is kept in place.
      place.holdArrival(open.shown.arrival);
      // The new section's pages, from where it was opened.
      paging.verticalPages()?.measure();
    }
    updateProgress();
  }

  /** The shown section is read in another language: its direction follows, and its words are marked again. */
  function readAgain(): void {
    if (!open.screen || !open.shown) return;
    const { content } = open.screen.view;
    setLanguage(content, open.shown.section.html);
    followDirection(content);
    marker.markWords({ again: true });
    void showBanners();
  }

  function showBanners(): Promise<void> {
    // As hideBanners: a block above the first paragraph whose section went is taken with it.
    if (open.screen && !lead.shown()?.isConnected) lead.clear();
    return chapterRows.show();
  }

  /** Hide the chapter rows (chapter-rows.ts); with `rows`, no book is open and the rows go too. */
  function hideBanners(rows = false): void {
    if (!open.screen) return;
    chapterRows.hide(rows);
    // The block above the first paragraph stays while its section does (the words marked again, a word list loaded:
    // Bjørn's block before page one went when the analyser arrived); another section, or the book closed, takes it.
    if (rows || !lead.shown()?.isConnected) lead.clear();
  }

  return { applyLayout, render, readAgain, showBanners, hideBanners };
}
