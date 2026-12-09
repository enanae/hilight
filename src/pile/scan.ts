/**
 * The sorting pile's view of a book (story SP3): every word met in the pages already read, how many times, how many
 * times it comes again further on, and how often in the next pages. Counted from the book's own text, so that it
 * works for a book read before the reading record existed. Little words (de, la, och) are counted too, in every
 * language: met so often, they come first, and a reader can give them a level early on (Ane, 4 Dec).
 */
import type { Book } from '../types';
import { readBook, readSection } from '../vocab/book-scan';

/** One section's vocabulary in reading order: each word's key and where it ends in the section's text. */
export interface SectionWords {
  keys: string[];
  ends: number[];
  length: number;
}

/** Where the reader is: a section, and how far through its text (0 to 1). */
export interface PilePlace {
  sectionIndex: number;
  fraction: number;
}

/** A word's counts around the reader's place. */
export interface Around {
  /** Times met before the place: in the pages read. */
  met: number;
  /** Times it comes after the place, to the book's end. */
  ahead: number;
  /** Times it comes in the next pages: the rest of this section and the whole of the next. */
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
  sections.forEach((section, index) => {
    const cut = index === place.sectionIndex ? place.fraction * section.length : index < place.sectionIndex ? Infinity : -Infinity;
    const next = index === place.sectionIndex + 1;
    section.keys.forEach((key, i) => {
      const counted = get(key);
      if (section.ends[i]! <= cut) counted.met += 1;
      else {
        counted.ahead += 1;
        if (index === place.sectionIndex || next) counted.soon += 1;
      }
    });
  });
  return counts;
}

/** The book's sections' words, from the one read of the book that Vocabulary and the footline share (see readBook). */
export function bookSections(book: Book, language: string, splitting: number): Promise<SectionWords[]> {
  return readBook(book, language, splitting);
}
