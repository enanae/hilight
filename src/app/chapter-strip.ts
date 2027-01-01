/**
 * The open book's chapters as a strip (R21 B, design study B "draw the part"): one segment per story chapter, in
 * reading order, the chapters read filled (story RK1's ticks, as Contents shows them), and the chapter a figure counts
 * lit, at the chapter end and Practice's start, so a reader sees which part the figure counts (lucia-8: 79%, 78% and 77%
 * a minute apart, for three parts).
 */
import type { Book } from '../types';
import { reader } from './book-reader';
import { bookChapters, chapterKeyOf, unmeasured } from './book-chapters';
import { readingOf } from './book-reading';
import { pathTo } from './contents';
import { openStory } from './story-range';

export interface Strip {
  /** How many chapters the story has. */
  chapters: number;
  /** The chapters read, by their place in the strip (0 is the first). */
  read: ReadonlySet<number>;
  /** The chapter the figure counts, by its place in the strip; null on the start page, where no figure is counted. */
  lit: number | null;
}

/**
 * The open book's strip, with section `section`'s chapter lit; null without a book, with
 * fewer than two chapters, or when the section is in none of them (a title page, credits).
 */
export function stripOf(book: Book | null, section: number): Strip | null {
  if (!book) return null;
  const lengths = reader.sectionLengths?.value ?? null;
  const story = openStory.value;
  const measured = lengths && story ? { lengths, story } : unmeasured(book.toc);
  const chapters = bookChapters(book.toc, measured.lengths, measured.story);
  if (chapters.length < 2) return null;
  const done = new Set(readingOf(book).read);
  const read = new Set(chapters.flatMap((key, i) => (done.has(key) ? [i] : [])));
  const key = chapterKeyOf(chapters, pathTo(book.toc, section, null)?.join('/') ?? null);
  const lit = key === null ? -1 : chapters.indexOf(key);
  return lit < 0 ? null : { chapters: chapters.length, read, lit };
}
