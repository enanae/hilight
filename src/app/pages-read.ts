/**
 * Which pages of the open book the reader has read. A card in Practice (card-sentence.ts) asks for whole sections, and
 * takes a sentence from anywhere in the section open now. The Family page (vocab/use-word-page.ts) says of a word that
 * the reader has read it, so there the section open now counts only up to the end of the page on screen.
 */
import { reader } from './book-reader';
import { readingOf } from './book-reading';
import { sectionsReadToTheEnd } from './contents';

/** Some sections of the open book, by their number. */
export type Pages = (section: number) => boolean;

/** Whether a place has been read: `share` is how much of the section's text is before it, 0 to 1. */
export type IsRead = (section: number, share: number) => boolean;

/**
 * The pages of the open book the reader has read, the first to look in first: up to the section open now, then the
 * chapters further on that were read to their end. A reader who had gone back to an earlier story was told that a word
 * of the story just read was in none of the chapters read (heuristic walkthrough, 28 Dec 2026).
 */
export function pagesRead(): Pages[] {
  const now = reader.sectionIndex.peek();
  return [(section) => section <= now, readToTheEnd()];
}

/** The chapters read to their end, wherever the reader is now. */
function readToTheEnd(): Pages {
  const book = reader.book.peek();
  const sections = book ? sectionsReadToTheEnd(book, new Set(readingOf(book).read)) : new Set<number>();
  return (section) => sections.has(section);
}

/** The same pages, but of the section open now only those up to the end of the page on screen, as it is at this moment. */
export function readUpToThisPage(): IsRead {
  const now = reader.sectionIndex.peek();
  const pageEnd = reader.screenSpan()?.to ?? reader.placeInSection();
  const isReadToTheEnd = readToTheEnd();
  return (section, share) => section < now || (section === now && share <= pageEnd) || isReadToTheEnd(section);
}
