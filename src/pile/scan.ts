/**
 * The sorting pile's view of a book (story SP3): every word met in the pages already read, how many times, how many
 * times it comes again further on, and how often in the next pages. Counted from the book's own text, so that it
 * works for a book read before the reading record existed. Little words (de, la, och) are counted too, in every
 * language: met so often, they come first, and a reader can give them a level early on (Ane, 4 Dec).
 */
import { chapterPages, nextPages, type Span } from '../practice/ahead';
import type { Book } from '../types';
import { readBook, readSection } from '../vocab/book-scan';

/** One section's vocabulary in reading order: each word's key and where it ends in the section's text. */
export interface SectionWords {
  keys: string[];
  ends: number[];
  length: number;
}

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

/** One section's words, from its blocks of text (what is not the book's text is left out, see readSection). */
export function sectionWords(blocks: readonly string[], language: string): SectionWords {
  return readSection(blocks, language);
}

/** Every word's counts around the place, given the book's sections in order. */
export function countsAround(sections: readonly SectionWords[], place: PilePlace): Map<string, Around> {
  const counts = new Map<string, Around>();
  const get = (key: string) => counts.get(key) ?? counts.set(key, { met: 0, ahead: 0, soon: 0 }).get(key)!;
  const soon = nextPagesOf(sections, place);
  sections.forEach((section, index) => {
    const cut = index === place.sectionIndex ? place.fraction * section.length : index < place.sectionIndex ? Infinity : -Infinity;
    section.keys.forEach((key, i) => {
      const counted = get(key);
      const end = section.ends[i]!;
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
function nextPagesOf(sections: readonly SectionWords[], place: PilePlace): (Span & { section: number }) | null {
  const here = sections[place.sectionIndex];
  const rest = here ? nextPages(here.length, place.fraction * here.length, place.pageChars) : null;
  if (rest) return { ...rest, section: place.sectionIndex };
  const next = sections.findIndex((section, index) => index > place.sectionIndex && section.keys.length > 0);
  return next < 0 ? null : { ...chapterPages(sections[next]!.length, place.pageChars), section: next };
}

/** The book's sections' words, from the one read of the book that Vocabulary and the footline share (see readBook). */
export function bookSections(book: Book, language: string, splitting: number): Promise<SectionWords[]> {
  return readBook(book, language, splitting);
}
