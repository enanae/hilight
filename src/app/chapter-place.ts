/**
 * Where the reader is among the chapters, for the bottom bar (story RK2) and Contents (story RK1): the chapter on
 * screen, the pages left in it, and its number among the story's chapters. A page is one of the reader's screens at
 * their text size, in the bottom bar and in Contents alike.
 */
import { reader } from './actions';
import { readingOf } from './book-reading';
import { bookChapters, chapterKeyOf } from './book-chapters';
import { CHARS_PER_PAGE, chapterPages, entryFacts, pathTo, roundPagesUp, type ContentsState, type EntryFacts, type StoryChars } from './contents';
import { formatCount } from './format';
import { openStory, storyProgress } from './story-range';
import { bookPage } from './vertical-foot';
import type { TocItem } from '../types';

/**
 * "3 pages left", "1 page left", "Last page": the whole pages left after the one on screen (pagesLeftOnScreen), in the
 * bottom bar and in Contents. It only says the number: the counting is pagesLeftOnScreen's and entryFacts'.
 */
export function pagesLeftText(pages: number): string {
  if (pages < 1) return 'Last page';
  return pages === 1 ? '1 page left' : `${formatCount(pages)} pages left`;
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
 * The pages left in the chapter on screen, the one count of them (the bottom bar, Contents' "You are here" and "Your
 * place", the warm-up): the reader's whole screens below the screen (R19: a short chapter at large text said "Last
 * page" on its first screen); where they cannot be measured, `estimate`, the whole pages after the place that
 * entryFacts counts from the characters left. Both are rounded by roundPagesUp (contents.ts).
 */
export function pagesLeftOnScreen(estimate: number | null): number | null {
  const screens = reader.screensLeft?.() ?? null;
  return screens === null ? estimate : roundPagesUp(screens);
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

/** The story's chapters once the book's text and story are measured (storyChapters), else null: no numbers yet. */
export function measuredChapters(toc: readonly TocItem[], lengths: readonly number[] | null, story: StoryChars | null): string[] | null {
  return lengths && story ? storyChapters(toc, lengths, story) : null;
}

export interface ChapterPlace {
  /** The Contents entry the reader is in, keyed as TocPanel keys them. */
  key: string | null;
  facts: EntryFacts | undefined;
  /** The chapter's number among the story's chapters, and how many there are; null outside them. */
  number: { at: number; of: number } | null;
}

/** The entry the reader is in, keyed as Contents keys them, and what Contents is told to work out its facts. */
function placeState(toc: readonly TocItem[], story: StoryChars | null): { key: string | null; state: ContentsState } {
  const book = reader.book.value;
  const path = pathTo(toc as TocItem[], reader.sectionIndex.value, null, reader.partFragment.value);
  const key = path?.join('/') ?? null;
  return { key, state: { currentKey: key, progress: reader.progress.value, read: new Set(readingOf(book).read), story, charsPerPage: charsPerPage(), pagesOf: sectionPages } };
}

/** Where the reader is now in the open book; read in a render, it follows the reader's place. */
export function chapterPlace(): ChapterPlace {
  const book = reader.book.value;
  const lengths = reader.sectionLengths.value;
  const story = openStory.value;
  // Worked out again once a long chapter is all laid out: its pages left were partly guessed until then (D1, 10 Dec:
  // the bottom bar said "35 pages left" on the first page of a chapter Contents counts as 35 pages).
  void reader.farParagraphsLaidOut?.value;
  if (!book) return { key: null, facts: undefined, number: null };
  const toc = book.toc;
  const { key, state } = placeState(toc, story);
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

/**
 * "Page 12 of 240 in the book" (the vertical foot, VR10): the story's length as the sum of the pages Contents shows for
 * its chapters (chapterPages), and the page on screen among them, from the pages left in its chapter. Null while the
 * book's text or story is not measured.
 */
export function storyPage(): { at: number; of: number } | null {
  const book = reader.book.value;
  const lengths = reader.sectionLengths.value;
  const story = openStory.value;
  if (!book || !lengths || !story) return null;
  const { key, state } = placeState(book.toc, story);
  const chapters = storyChapters(book.toc, lengths, story);
  const pages = chapterPages(chapters, book.toc, lengths, { ...state, shown: shownSpan() });
  const at = key === null ? -1 : chapters.indexOf(key);
  const facts = at < 0 ? undefined : chapterPlace().facts;
  const left = facts?.pages ? facts.pagesLeft : null;
  return bookPage(pages, left === null || !facts?.pages ? null : { chapter: at, page: facts.pages - left }, storyProgress.value);
}
