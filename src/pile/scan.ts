/**
 * The sorting pile's view of a book (story SP3): every word met in the pages already read, how many times, how many
 * times it comes again further on, and how often in the next pages. Counted from the book's own text, so that it
 * works for a book read before the reading record existed. Little words (de, la, och) are counted too, in every
 * language: met so often, they come first, and a reader can give them a level early on (Ane, 4 Dec).
 */
import { chapterPages, nextPages, type Span } from '../practice/ahead';
import type { SectionRead } from '../vocab/book-read';

/** Where the reader is: a section, and how far through its text (0 to 1); and the characters on one of their pages. */
export interface PilePlace {
  sectionIndex: number;
  fraction: number;
  pageChars: number;
}

/** A word's counts around the reader's place. */
export interface Around {
  /** Times met before the place: in the pages read. */
  met: number;
  /** Times it comes after the place, to the book's end. */
  ahead: number;
  /** Times it comes in the next pages, as the warm-up takes them (nextPages and chapterPages, practice/ahead.ts). */
  soon: number;
}

/** Every word's counts around the place, given the book's sections in order. */
export function countsAround(sections: readonly SectionRead[], place: PilePlace): Map<string, Around> {
  const counts = new Map<string, Around>();
  const get = (key: string) => counts.get(key) ?? counts.set(key, { met: 0, ahead: 0, soon: 0 }).get(key)!;
  const soon = nextPagesOf(sections, place);
  sections.forEach((section, index) => {
    const cut = index === place.sectionIndex ? place.fraction * section.length : index < place.sectionIndex ? Infinity : -Infinity;
    section.eachCounted((key, end) => {
      const counted = get(key);
      if (end <= cut) counted.met += 1;
      else {
        counted.ahead += 1;
        if (soon && index === soon.section && end > soon.from && end <= soon.to) counted.soon += 1;
      }
    });
  });
  return counts;
}

/**
 * The next pages from the place, as the warm-up takes them: the rest of this section up to a few pages, or, with less
 * than a page of it left, the next section with words (practice/ahead.ts). Null at the book's end.
 */
function nextPagesOf(sections: readonly SectionRead[], place: PilePlace): (Span & { section: number }) | null {
  const here = sections[place.sectionIndex];
  const rest = here ? nextPages(here.length, place.fraction * here.length, place.pageChars) : null;
  if (rest) return { ...rest, section: place.sectionIndex };
  const next = sections.findIndex((section, index) => index > place.sectionIndex && section.hasCounted());
  return next < 0 ? null : { ...chapterPages(sections[next]!.length, place.pageChars), section: next };
}
