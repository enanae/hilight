/**
 * The record of each book's reading (stories RK1, RK3): kept per book, merged from a backup so that nothing read is
 * lost, and for books read before it, the ticks Contents showed then, kept once.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { BOOK_READING_KEY, READING_KEPT_KEY, bookReading, cleanBookReading, keepOldTicksOnce, mergeBookReading, readingOf, updateReading } from '../src/app/book-reading';
import { makeBackup, restoreBackupFile } from '../src/app/backup';
import { entriesBefore } from '../src/app/contents';
import { BOOK_POSITIONS_KEY } from '../src/app/state';
import type { TocItem } from '../src/types';

const BOOK = { title: 'Niebla', author: 'Unamuno' };
const KEY = 'Niebla\nUnamuno';

beforeEach(() => {
  localStorage.clear();
  bookReading.value = {};
});

describe('the record of a book', () => {
  it('keeps the chapters read and Finished per book, and drops what is malformed', () => {
    updateReading(BOOK, (entry) => ({ ...entry, read: ['0', '1/2'], finished: true }));
    expect(readingOf(BOOK)).toEqual({ read: ['0', '1/2'], finished: true });
    expect(JSON.parse(localStorage.getItem(BOOK_READING_KEY)!)).toEqual({ [KEY]: { read: ['0', '1/2'], finished: true } });
    expect(cleanBookReading({ [KEY]: { read: ['0', 'x', 3], start: { sectionIndex: -1 } }, '': { read: [] } })).toEqual({ [KEY]: { read: ['0'] } });
  });

  it('joins a backup’s ticks to this device’s, and takes its corrections of the story’s edges', () => {
    updateReading(BOOK, (entry) => ({ ...entry, read: ['0'] }));
    mergeBookReading({ [KEY]: { read: ['1'], finished: true, end: 'file' } });
    expect(readingOf(BOOK)).toEqual({ read: ['0', '1'], finished: true, end: 'file' });
  });

  it('keeps the ticks through a backup and its restore', async () => {
    updateReading(BOOK, (entry) => ({ ...entry, read: ['0', '2'], finished: true }));
    const backup = await makeBackup();
    bookReading.value = {};
    localStorage.removeItem(BOOK_READING_KEY);
    await restoreBackupFile(new File([JSON.stringify(backup)], 'backup.json'));
    expect(readingOf(BOOK).read).toEqual(['0', '2']);
    expect(readingOf(BOOK).finished).toBe(true);
  });
});

describe('books read before chapters were ticked by reading', () => {
  it('note their place once, so that Contents keeps showing the ticks it showed', () => {
    localStorage.setItem(BOOK_POSITIONS_KEY, JSON.stringify([{ book: KEY, sectionIndex: 2, scrollFraction: 0.5 }]));
    keepOldTicksOnce();
    expect(readingOf(BOOK).legacy).toEqual({ sectionIndex: 2, scrollFraction: 0.5 });
    expect(localStorage.getItem(READING_KEPT_KEY)).toBe('1');
    // Only once: a book read from now on is not given ticks by its place.
    bookReading.value = {};
    keepOldTicksOnce();
    expect(readingOf(BOOK).legacy).toBeUndefined();
  });

  it('are given the chapters that ended before their place, as Contents ticked them then', () => {
    const toc: TocItem[] = [0, 1, 2, 3].map((i) => ({ label: `C${i}`, location: { sectionIndex: i, fragment: null }, children: [] }));
    // Halfway into the third of four chapters of 1,000 characters.
    expect(entriesBefore(toc, [1000, 1000, 1000, 1000], 2500 / 4000, null)).toEqual(['0', '1']);
    // Not the title page before the story.
    expect(entriesBefore(toc, [1000, 1000, 1000, 1000], 2500 / 4000, { start: 1000, end: 4000 })).toEqual(['1']);
  });
});
