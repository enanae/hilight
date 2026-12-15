/**
 * What each book's reading has been (stories RK1 and RK3), kept on this device and in backups with the book's other
 * choices: the Contents entries read to their end, whether the story's last page was reached by reading on, where
 * the story was found to start and end, and the reader's corrections of those. Kept by the book's title and author,
 * as its language is (state.ts, bookKey), for the books read last.
 */
import { effect, signal } from '@preact/signals';
import type { StoryPlace } from '../reader/story-end';
import { readStored, writeStored } from '../storage';
import type { Book } from '../types';
import { BOOK_POSITIONS_KEY, bookKey } from './state';

export const BOOK_READING_KEY = 'hilight-book-reading';
/** Set once this device's books read before story RK1 were given their old ticks to keep (see LegacyPlace). */
export const READING_KEPT_KEY = 'hilight-book-reading-kept';
/** How many books are kept: the most recently changed. */
export const BOOK_READING_MAX = 200;

/** Where a book read before story RK1 was left: Contents then ticked every chapter before it. */
export interface LegacyPlace {
  sectionIndex: number;
  scrollFraction: number;
}

/** A story's start or end: a place in the text, or 'file' for the file's own start or end. */
export type StoryEdge = StoryPlace | 'file';

export interface BookReading {
  /** The Contents entries read to their end, keyed as TocPanel keys them ("0/2"). */
  read: string[];
  /** The story's last page came on screen while reading on. */
  finished?: true;
  /** Where the story was found to start and end, once looked for. */
  found?: { start: StoryEdge; end: StoryEdge };
  /** Where the reader said it starts or ends, in "This book, as HiLight read it". */
  start?: StoryEdge;
  end?: StoryEdge;
  /** A book read before story RK1, not opened since: its old ticks are worked out once its text is measured. */
  legacy?: LegacyPlace;
  /**
   * The story's chapters, keyed as `read` is, as the book was last measured (book-chapters.ts): so that the start
   * page can draw a book's chapters, those read filled, without opening it (R21 B).
   */
  chapters?: string[];
}

/** Where a book's story starts and ends: the reader's corrections, else what was found; null while neither is known. */
export function storyEdgesOf(entry: BookReading | undefined): { start: StoryEdge; end: StoryEdge } | null {
  const start = entry?.start ?? entry?.found?.start;
  const end = entry?.end ?? entry?.found?.end;
  return start && end ? { start, end } : null;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isShare = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;
const isIndex = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

function cleanEdge(value: unknown): StoryEdge | undefined {
  if (value === 'file') return 'file';
  if (!isObject(value) || !isIndex(value.sectionIndex) || !isIndex(value.textOffset) || !isShare(value.share)) return undefined;
  return { sectionIndex: value.sectionIndex, textOffset: value.textOffset, share: value.share };
}

function cleanEntry(value: unknown): BookReading | undefined {
  if (!isObject(value)) return undefined;
  const read = Array.isArray(value.read) ? value.read.filter((key): key is string => typeof key === 'string' && /^\d+(\/\d+)*$/u.test(key)) : [];
  const entry: BookReading = { read: [...new Set(read)] };
  if (value.finished === true) entry.finished = true;
  const found = isObject(value.found) ? { start: cleanEdge(value.found.start), end: cleanEdge(value.found.end) } : null;
  if (found?.start && found.end) entry.found = { start: found.start, end: found.end };
  const start = cleanEdge(value.start);
  if (start) entry.start = start;
  const end = cleanEdge(value.end);
  if (end) entry.end = end;
  if (isObject(value.legacy) && isIndex(value.legacy.sectionIndex) && isShare(value.legacy.scrollFraction)) {
    entry.legacy = { sectionIndex: value.legacy.sectionIndex, scrollFraction: value.legacy.scrollFraction };
  }
  if (Array.isArray(value.chapters)) {
    const chapters = value.chapters.filter((key): key is string => typeof key === 'string' && /^\d+(\/\d+)*$/u.test(key));
    if (chapters.length > 0) entry.chapters = [...new Set(chapters)];
  }
  return entry;
}

/** The records well formed and at most BOOK_READING_MAX of them, the last changed last; undefined when there are none. */
export function cleanBookReading(value: unknown): Record<string, BookReading> | undefined {
  if (!isObject(value)) return undefined;
  const entries = Object.entries(value)
    .filter(([key]) => key !== '')
    .map(([key, entry]) => [key, cleanEntry(entry)] as const)
    .filter((entry): entry is readonly [string, BookReading] => entry[1] !== undefined);
  return entries.length ? Object.fromEntries(entries.slice(-BOOK_READING_MAX)) : undefined;
}

function stored(): Record<string, BookReading> {
  try {
    return cleanBookReading(JSON.parse(readStored(BOOK_READING_KEY) ?? '{}')) ?? {};
  } catch {
    return {};
  }
}

/** Each book's record, by bookKey. */
export const bookReading = signal<Record<string, BookReading>>(stored());
effect(() => {
  const records = bookReading.value;
  if (Object.keys(records).length) writeStored(BOOK_READING_KEY, JSON.stringify(records));
});

/** A book's record, or an empty one. */
export function readingOf(book: Pick<Book, 'title' | 'author'> | null): BookReading {
  const key = book && bookKey(book);
  return (key && bookReading.value[key]) || { read: [] };
}

/** Change a book's record (a book without a title is not kept); kept last, so that the oldest records go first. */
export function updateReading(book: Pick<Book, 'title' | 'author'>, change: (entry: BookReading) => BookReading): void {
  const key = bookKey(book);
  if (!key) return;
  const all = bookReading.peek();
  const next = change(all[key] ?? { read: [] });
  if (next === all[key]) return;
  const rest = Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
  bookReading.value = cleanBookReading({ ...rest, [key]: next }) ?? {};
}

/**
 * Restored from a backup: the entries read and Finished join this device's (nothing read is lost), the file's
 * corrections of where the story starts and ends win for a book both corrected, and a book this device has no record
 * of takes the file's.
 */
export function mergeBookReading(value: unknown): void {
  const restored = cleanBookReading(value);
  if (!restored) return;
  const merged = { ...bookReading.peek() };
  for (const [key, theirs] of Object.entries(restored)) {
    const ours = merged[key];
    if (!ours) {
      merged[key] = theirs;
      continue;
    }
    const joined: BookReading = { ...ours, ...theirs, read: [...new Set([...ours.read, ...theirs.read])] };
    if (ours.finished || theirs.finished) joined.finished = true;
    merged[key] = joined;
  }
  bookReading.value = cleanBookReading(merged) ?? {};
}

/**
 * Once per device: every book with a place kept before story RK1 keeps the ticks Contents showed for it then
 * (Decision beyond the studies, flagged to Ane). They are worked out when the book is next opened and its text is
 * measured; from then on only reading to a chapter's end adds a tick.
 */
export function keepOldTicksOnce(): void {
  if (readStored(READING_KEPT_KEY) !== null) return;
  let positions: unknown = [];
  try {
    positions = JSON.parse(readStored(BOOK_POSITIONS_KEY) ?? '[]');
  } catch {
    positions = [];
  }
  const all = { ...bookReading.peek() };
  for (const position of Array.isArray(positions) ? positions : []) {
    if (!isObject(position) || typeof position.book !== 'string' || !isIndex(position.sectionIndex) || !isShare(position.scrollFraction)) continue;
    if (all[position.book]) continue;
    all[position.book] = { read: [], legacy: { sectionIndex: position.sectionIndex, scrollFraction: position.scrollFraction } };
  }
  bookReading.value = cleanBookReading(all) ?? {};
  writeStored(READING_KEPT_KEY, '1');
}
keepOldTicksOnce();
