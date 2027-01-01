/**
 * How many characters of text fill a screen (charsPerScreen), kept per book and layout, so that a page is the same
 * length in every chapter. Measured on each chapter shown, the pages of every chapter in Contents changed with the
 * chapter on screen (R21 graham-9, stefan-7, inspect-3). A settled measure is stored, so the pages stay when the app
 * is opened again (R21 hana-1).
 */
import { readStored, writeStored } from '../storage';
import type { Book } from '../types';

/**
 * Once text this many screens long is measured at a layout, the measure of charsPerScreen stays while the layout
 * does: a page is then the same length in every chapter, and Contents' counts do not change from one visit to the next.
 */
const SETTLED_SCREENS = 6;
/** Where the settled measure of charsPerScreen is stored, for the book and layout it was taken at. */
const PAGE_MEASURE_KEY = 'hilight-page-measure';
/**
 * How a stored measure was taken. One stored before 27 Dec 2026 has no number: paragraphs off the page could be counted
 * in it (guessed-text.ts), so it is measured again.
 */
const MEASURED_AS = 2;
/** A book, as told apart from others when stored. */
const bookKey = (b: Book): string => `${b.title}\u0000${b.author}\u0000${b.sectionCount}`;

/** A measure of charsPerScreen: for a book, at a layout, over so many screens of text. */
export interface Measure {
  book: Book;
  layout: string;
  perScreen: number;
  screens: number;
}

export interface PageMeasure {
  /** Keep a measure: the first at a layout, then a longer one until one is SETTLED_SCREENS long. Whether it was kept. */
  keep(perScreen: number, screens: number): boolean;
  /** The measure kept for the book and layout on screen: the one stored when this one is for another; else the last. */
  kept(): Measure | null;
  /** Whether the measure kept is settled for the book and layout on screen: then nothing is measured again. */
  settled(): boolean;
}

/**
 * `layout`: what a page's length depends on besides the book (screen, text size, line spacing, typeface), or null with
 * no text on screen.
 */
export function createPageMeasure(book: () => Book | null, layout: () => string | null): PageMeasure {
  let measure: Measure | null = null;

  function kept(): Measure | null {
    const b = book();
    const now = layout();
    if (!b || now === null) return measure;
    if (measure && measure.book === b && measure.layout === now) return measure;
    try {
      const saved = JSON.parse(readStored(PAGE_MEASURE_KEY) ?? 'null') as { as?: unknown; book?: unknown; layout?: unknown; perScreen?: unknown; screens?: unknown } | null;
      if (saved && saved.as === MEASURED_AS && saved.book === bookKey(b) && saved.layout === now && typeof saved.perScreen === 'number' && saved.perScreen > 0 && typeof saved.screens === 'number') {
        measure = { book: b, layout: now, perScreen: saved.perScreen, screens: saved.screens };
      }
    } catch {
      // Not a measure: one is taken again.
    }
    return measure;
  }

  return {
    keep(perScreen, screens) {
      const b = book();
      if (!b) return false;
      const now = layout() ?? '';
      const before = kept();
      if (before && before.book === b && before.layout === now && (before.screens >= SETTLED_SCREENS || screens <= before.screens)) return false;
      measure = { book: b, layout: now, perScreen, screens };
      if (screens >= SETTLED_SCREENS) writeStored(PAGE_MEASURE_KEY, JSON.stringify({ as: MEASURED_AS, book: bookKey(b), layout: now, perScreen, screens }));
      return true;
    },
    kept,
    settled() {
      const measured = kept();
      return measured !== null && measured.book === book() && measured.screens >= SETTLED_SCREENS && measured.layout === (layout() ?? '');
    },
  };
}
