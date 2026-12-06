/**
 * Where the reader is among the chapters, for the bottom bar (story RK2) and Contents (story RK1): the chapter on
 * screen, the pages left in it as Contents counts pages, and its number among the story's chapters.
 */
import { reader } from './actions';
import { readingOf } from './book-reading';
import { entryBounds, entryFacts, pathTo, type EntryFacts, type StoryChars } from './contents';
import { formatCount } from './format';
import { openStory } from './story-range';
import type { TocItem } from '../types';

/** "3 pages left", "1 page left", "Last page": pages as Contents counts them, from the reader's place (the bottom bar says "Last page" too). */
export function pagesLeftText(pages: number): string {
  const whole = Math.round(pages);
  if (whole < 1) return 'Last page';
  return whole === 1 ? '1 page left' : `${formatCount(whole)} pages left`;
}

/** The story's chapters as Contents lists them at the top level: those with text inside the story. */
export function storyChapters(toc: readonly TocItem[], lengths: readonly number[], story: StoryChars): string[] {
  return entryBounds(toc, lengths)
    .filter((entry) => entry.depth === 0 && entry.end > entry.start && entry.start < story.end && entry.end > story.start)
    .map((entry) => entry.key);
}

export interface ChapterPlace {
  /** The Contents entry the reader is in, keyed as TocPanel keys them. */
  key: string | null;
  facts: EntryFacts | undefined;
  /** The chapter's number among the story's top-level chapters, and how many there are; null outside them. */
  number: { at: number; of: number } | null;
}

/** Where the reader is now in the open book; read in a render, it follows the reader's place. */
export function chapterPlace(): ChapterPlace {
  const book = reader.book.value;
  const lengths = reader.sectionLengths.value;
  const story = openStory.value;
  if (!book) return { key: null, facts: undefined, number: null };
  const toc = book.toc;
  const path = pathTo(toc, reader.sectionIndex.value, null, reader.partFragment.value);
  const key = path?.join('/') ?? null;
  const state = { currentKey: key, progress: reader.progress.value, read: new Set(readingOf(book).read), story };
  let facts = entryFacts(toc, lengths, state).get(key ?? '');
  // A chapter that shares its file with others is measured on screen.
  if (facts && facts.pagesLeft === null && lengths) {
    const span = reader.screenSpan();
    if (span) facts = entryFacts(toc, lengths, { ...state, shown: span }).get(key ?? '');
  }
  const chapters = lengths && story ? storyChapters(toc, lengths, story) : [];
  const top = key?.split('/')[0];
  const at = top === undefined ? -1 : chapters.indexOf(top);
  return { key, facts, number: at < 0 ? null : { at: at + 1, of: chapters.length } };
}
