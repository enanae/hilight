/**
 * Which chapters the reader read (story RK1): a chapter is read when its end came on screen while reading on through
 * it, by scrolling or paging from earlier on, with no jump in between. A jump (Contents, search, a link, Previous or
 * Next chapter, Back to my place, a word shown from Vocabulary) never adds or removes a tick: reading starts again
 * where it landed. A short chapter that fits on one screen is read once it has been on screen while reading on, not
 * when jumped over. The story is finished (story RK3) the same way, when its last page comes on screen;
 * a book of short stories as storiesFinished says.
 */
import { effect, untracked } from '@preact/signals';
import type { ScreenSpan } from '../reader/reader';
import { offsets } from '../reader/text-lengths';
import type { Book, TocItem } from '../types';
import { reader } from './book-reader';
import { readingOf, updateReading, type BookReading } from './book-reading';
import { bookChapters } from './book-chapters';
import { CHARS_PER_PAGE, entriesBefore, entryBounds, type StoryChars } from './contents';
import { isOpenStoryCollection, type StoriesRead } from './starter-books';
import { openStory, storyChars, storyEdges } from './story-range';
import { currentSitting, noteWordsRead } from './diary';
import { isVocabularySpan } from '../reader/highlighter';

/**
 * The running words on screen not counted yet in the sitting under way (story PG3), each place in the text once; the
 * places are noted as counted. Nothing while a long chapter is still being marked, when a word's place is not final.
 */
export function newWordsOnScreen(seen: Set<string>): number {
  if (reader.marking.peek()) return 0;
  const section = reader.sectionIndex.peek();
  let count = 0;
  for (const { span, at } of reader.wordsOnScreen()) {
    const place = `${section}:${at}`;
    if (seen.has(place) || !isVocabularySpan(span)) continue;
    seen.add(place);
    count++;
  }
  return count;
}

/** A run of reading on: where it started, and where the first and the last screen ended, in characters from the book's start. */
export interface Run {
  start: number;
  firstTo: number;
  lastTo: number;
  /** When it started, in milliseconds. */
  since: number;
}

/** Faster than a practised reader reads their own language: a screen left sooner than this allows was only looked at. */
const FASTEST_CHARS_PER_SECOND = 40;

/** When the reader can have read from the start of a run to a place that was on its first screen. */
const readableAt = (run: Run, end: number) => run.since + ((end - run.start) / FASTEST_CHARS_PER_SECOND) * 1000;

/** The screens of one run touch: a screen that starts more than this past the last one's end came by a jump. */
const RUN_GAP = CHARS_PER_PAGE;

/** The screen as characters from the book's start. */
export function screenChars(lengths: readonly number[], span: ScreenSpan): { from: number; to: number } {
  const { before } = offsets(lengths);
  const sectionStart = before[span.sectionIndex] ?? 0;
  const size = lengths[span.sectionIndex] ?? 0;
  return { from: sectionStart + span.from * size, to: sectionStart + span.to * size };
}

/**
 * One look at the screen: the run it belongs to, and the entries and the story end read by it. `jumped`: the reader
 * jumped since the last look, or the page is still settling after a jump. A screen after a jump, or one that does not
 * follow the last, starts a new run and reads nothing. A story that ends on the first screen of a run is read once
 * there was time to read it; `lookAgainAt` is when that will be, for a reader who does not scroll before then.
 */
export function readOn(
  run: Run | null,
  screen: { from: number; to: number },
  jumped: boolean,
  ends: readonly { key: string; end: number }[],
  storyEnd: number,
  now: number,
): { run: Run; read: string[]; finished: boolean; follows: boolean; lookAgainAt: number | null } {
  const follows = run !== null && !jumped && screen.from <= run.lastTo + RUN_GAP;
  const next: Run = follows
    ? { ...run, start: Math.min(run.start, screen.from), lastTo: screen.to }
    : { start: screen.from, firstTo: screen.to, lastTo: screen.to, since: now };
  const shown = (end: number) => end > next.start && end <= screen.to;
  const early = (end: number) => end <= next.firstTo && now < readableAt(next, end);
  const passed = (end: number) => follows && shown(end) && !early(end);
  const waiting = [...ends.map((entry) => entry.end), storyEnd].filter((end) => shown(end) && early(end));
  return {
    run: next,
    read: ends.filter((entry) => passed(entry.end)).map((entry) => entry.key),
    finished: passed(storyEnd),
    follows,
    lookAgainAt: waiting.length > 0 ? Math.min(...waiting.map((end) => readableAt(next, end))) : null,
  };
}

/**
 * The entries of the story with text, by where they end; an entry shared with others in its file only while measured
 * on screen. An entry with children is read through them (withParents), not by its own end.
 */
export function storyEnds(toc: readonly TocItem[], lengths: readonly number[], span: ScreenSpan, story: StoryChars): { key: string; end: number }[] {
  const all = entryBounds(toc, lengths, { sectionIndex: span.sectionIndex, parts: span.parts });
  const parents = new Set(all.flatMap((entry) => entry.key.split('/').slice(0, -1).map((_, i, path) => path.slice(0, i + 1).join('/'))));
  return all
    .filter((entry) => !parents.has(entry.key) && !entry.shared && entry.end > entry.start && entry.start < story.end && entry.end > story.start)
    .map((entry) => ({ key: entry.key, end: Math.min(entry.end, story.end) }));
}

/** An entry with children is read once every child with a place in the book is read. */
export function withParents(toc: readonly TocItem[], read: ReadonlySet<string>): Set<string> {
  const all = new Set(read);
  // Each entry: read, not read, or null for one with no place in the book and nothing read under it.
  const visit = (items: readonly TocItem[], path: string): (boolean | null)[] =>
    items.map((item, i) => {
      const key = path + i;
      const children = visit(item.children, `${key}/`);
      if (children.includes(true) && !children.includes(false)) all.add(key);
      if (all.has(key)) return true;
      return item.location || children.includes(false) ? false : null;
    });
  visit(toc, '');
  return all;
}

/**
 * Whether a book of short stories is finished: every story read, or its last page reached with at least half of them
 * read. A look at the last story alone finished all 21, and the start page offered another book (simulated reader,
 * 25 Dec 2026).
 */
export function storiesFinished(stories: readonly string[], read: ReadonlySet<string>, lastPage: boolean): boolean {
  if (stories.length === 0) return lastPage;
  const count = stories.filter((story) => read.has(story)).length;
  return count === stories.length || (lastPage && count * 2 >= stories.length);
}

/**
 * How many stories of an open book of short stories are read, while reaching its last page would not finish it
 * (storiesFinished); else null. The last story's end is then the end of a story, not of the book.
 */
export function storiesLeft(book: Pick<Book, 'title' | 'author'>): StoriesRead | null {
  if (!isOpenStoryCollection(book)) return null;
  const { chapters = [], read, finished } = readingOf(book);
  const done = new Set(read);
  if (finished || storiesFinished(chapters, done, true)) return null;
  return { read: chapters.filter((key) => done.has(key)).length, all: chapters.length };
}

/** A record with the entries read and Finished added; the same record when nothing is new. */
function adding(entry: BookReading, toc: readonly TocItem[], read: readonly string[], finished: boolean): BookReading {
  const keys = withParents(toc, new Set([...entry.read, ...read]));
  const more = keys.size > entry.read.length;
  if (!more && (!finished || entry.finished)) return entry;
  return { ...entry, read: [...keys], ...(finished || entry.finished ? { finished: true as const } : {}) };
}

/** How long after a jump the page is still settling (a place restored, a late font): what it shows is not read yet. */
const SETTLE_MS = 700;
/** Looks at the screen at most this often while scrolling. */
const LOOK_EVERY_MS = 200;

/**
 * Follow the reader's screen and note the chapters read and the story finished. A book read before story RK1 gets
 * its old ticks here, once its text is measured (book-reading.ts, keepOldTicksOnce).
 */
export function watchReading(): () => void {
  let run: Run | null = null;
  let jumps = -1;
  let jumpedAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let laterLook: ReturnType<typeof setTimeout> | undefined;
  let book = reader.book.peek();
  /** The places in the text counted as read in the sitting under way (story PG3). */
  let counted = { sitting: currentSitting.peek(), seen: new Set<string>() };

  const look = () => {
    timer = undefined;
    clearTimeout(laterLook);
    const open = reader.book.peek();
    const lengths = reader.sectionLengths.peek();
    const span = reader.screenSpan();
    const story = openStory.peek();
    if (!open || !lengths || !span || !story) return;
    const nowJumps = reader.jumps.peek();
    if (nowJumps !== jumps) {
      jumps = nowJumps;
      jumpedAt = Date.now();
    }
    const settling = Date.now() - jumpedAt < SETTLE_MS;
    const step = readOn(run, screenChars(lengths, span), settling, storyEnds(open.toc, lengths, span, story), story.end, Date.now());
    run = step.run;
    // Words count as read when they come on screen while reading on; a screen reached by a jump does not (story PG3).
    // A new sitting counts every place again; the first one of an opened book takes over what was counted before it began.
    const sitting = currentSitting.peek();
    if (counted.sitting !== sitting) counted = { sitting, seen: counted.sitting === null ? counted.seen : new Set() };
    if (step.follows) noteWordsRead(newWordsOnScreen(counted.seen));
    if (step.read.length > 0 || step.finished) {
      updateReading(open, (entry) => {
        const finished = isOpenStoryCollection(open) ? storiesFinished(entry.chapters ?? [], new Set([...entry.read, ...step.read]), step.finished) : step.finished;
        return adding(entry, open.toc, step.read, finished);
      });
    }
    // A look while settling may be the last one: the screen is looked at again once the page has settled.
    if (settling) timer = setTimeout(look, SETTLE_MS);
    else if (step.lookAgainAt !== null) laterLook = setTimeout(look, step.lookAgainAt - Date.now());
  };

  const stopLooking = effect(() => {
    void reader.progress.value;
    void reader.jumps.value;
    const open = reader.book.value;
    if (open !== book) {
      book = open;
      run = null;
      counted = { sitting: null, seen: new Set() };
    }
    timer ??= setTimeout(look, LOOK_EVERY_MS);
  });

  const stopKeeping = effect(() => {
    const open = reader.book.value;
    const lengths = reader.sectionLengths.value;
    const edges = storyEdges.value;
    const legacy = readingOf(open).legacy;
    if (!open || !lengths || !legacy || !edges) return;
    const story = storyChars(lengths, edges);
    const { before, total } = offsets(lengths);
    const place = total === 0 ? 0 : ((before[legacy.sectionIndex] ?? 0) + legacy.scrollFraction * (lengths[legacy.sectionIndex] ?? 0)) / total;
    // Contents and the shelf said Finished at 100%, rounded.
    const finished = Math.round(place * 100) >= 100;
    updateReading(open, ({ legacy: _done, ...entry }) => adding(entry, open.toc, entriesBefore(open.toc, lengths, place, story), finished));
  });

  // The book's chapters, kept with its record so that the start page can draw them (R21 B, the shelf's strip).
  const stopChapters = effect(() => {
    const open = reader.book.value;
    const lengths = reader.sectionLengths.value;
    const story = openStory.value;
    if (!open || !lengths || !story) return;
    const chapters = bookChapters(open.toc, lengths, story);
    const kept = untracked(() => readingOf(open).chapters) ?? [];
    if (chapters.length === kept.length && chapters.every((key, i) => key === kept[i])) return;
    updateReading(open, (entry) => (chapters.length > 0 ? { ...entry, chapters } : (({ chapters: _gone, ...rest }) => rest)(entry)));
  });

  return () => {
    clearTimeout(timer);
    clearTimeout(laterLook);
    stopLooking();
    stopKeeping();
    stopChapters();
  };
}
