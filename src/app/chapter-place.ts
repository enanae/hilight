/**
 * Where the reader is among the chapters, for the bottom bar (story RK2) and Contents (story RK1): the chapter on
 * screen, the pages left in it, and its number among the story's chapters. A page is one of the reader's screens at
 * their text size, in the bottom bar and in Contents alike.
 */
import { reader } from './actions';
import { readingOf } from './book-reading';
import { bookChapters, chapterKeyOf } from './book-chapters';
import { CHARS_PER_PAGE, entryFacts, pathTo, type EntryFacts, type StoryChars } from './contents';
import { formatCount } from './format';
import { openStory } from './story-range';
import type { TocItem } from '../types';

/** "3 pages left", "1 page left", "Last page": pages from the reader's place, in the bottom bar and in Contents. */
export function pagesLeftText(pages: number): string {
  const whole = Math.round(pages);
  if (whole < 1) return 'Last page';
  return whole === 1 ? '1 page left' : `${formatCount(whole)} pages left`;
}

/** The characters of text on a page: on one of the reader's screens once measured, else a printed page's. */
export function charsPerPage(): number {
  return reader.charsPerScreen?.() ?? CHARS_PER_PAGE;
}

/** The pages a whole section fills, where it was shown at this text size and screen; null where not. */
export function sectionPages(section: number): number | null {
  return reader.sectionScreens?.(section) ?? null;
}

/**
 * The pages left in the chapter on screen, counted in the reader's screens below the screen (R19: a short chapter at
 * large text said "Last page" on its first screen); estimate, from the characters left, where they cannot be measured.
 */
export function pagesLeftOnScreen(estimate: number | null): number | null {
  const screens = reader.screensLeft?.() ?? null;
  return screens === null ? estimate : Math.ceil(screens - 0.02);
}

/**
 * The shown section's text on screen, to measure the chapters that share its file by; null while its words are
 * marked, as its parts are found only then (R21 rosa-12: a book of tales in one file said "118 pages left" while it
 * opened, its whole file counted as the first tale).
 */
export function shownSpan(): ReturnType<typeof reader.screenSpan> {
  return reader.marking.value ? null : reader.screenSpan();
}

/** The story's chapters, keyed as Contents keys its entries: the one count of chapters (book-chapters.ts). */
export function storyChapters(toc: readonly TocItem[], lengths: readonly number[], story: StoryChars): string[] {
  return bookChapters(toc, lengths, story);
}

export interface ChapterPlace {
  /** The Contents entry the reader is in, keyed as TocPanel keys them. */
  key: string | null;
  facts: EntryFacts | undefined;
  /** The chapter's number among the story's chapters, and how many there are; null outside them. */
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
  const state = { currentKey: key, progress: reader.progress.value, read: new Set(readingOf(book).read), story, charsPerPage: charsPerPage(), pagesOf: sectionPages };
  let facts = entryFacts(toc, lengths, state).get(key ?? '');
  // A chapter that shares its file with others is measured on screen.
  if (facts && facts.pagesLeft === null && lengths) {
    const span = shownSpan();
    if (span) facts = entryFacts(toc, lengths, { ...state, shown: span }).get(key ?? '');
  }
  if (facts) facts = { ...facts, pagesLeft: pagesLeftOnScreen(facts.pagesLeft) };
  const chapters = lengths && story ? storyChapters(toc, lengths, story) : [];
  const chapter = chapterKeyOf(chapters, key);
  const at = chapter === null ? -1 : chapters.indexOf(chapter);
  return { key, facts, number: at < 0 ? null : { at: at + 1, of: chapters.length } };
}
