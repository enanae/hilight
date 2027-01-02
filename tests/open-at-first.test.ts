/** Which of a word's sentences is open at first: one near the reader, but not on the page being read (1 Jan 2027). */
import { describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import type { Book } from '../src/types';

const book = {} as Book;
const LENGTH = 100_000;
vi.mock('../src/app/book-reader', () => ({
  reader: { book: signal(null), progress: signal(0), sectionLengths: signal([100_000]), charsPerScreen: () => 2500, jumps: signal(0) },
}));
const { reader } = await import('../src/app/book-reader');
const { openAtFirst } = await import('../src/app/components/vocab/SentenceList');

/** Sentences at these many characters from the book's start. */
const at = (...places: number[]) => places.map((place) => ({ sectionIndex: 0, sentence: '', at: place / LENGTH }));

describe('the sentence open at first', () => {
  Object.assign(reader, { book: signal(book), progress: signal(50_000 / LENGTH) });

  it('is the nearest that is not on the reader’s own screen, which can hold more than a printed page', () => {
    expect(openAtFirst(at(10_000, 50_100, 51_700, 53_000), book)).toBe(3);
  });

  it('is the nearest when all are on the page being read', () => {
    expect(openAtFirst(at(50_900, 50_100), book)).toBe(1);
  });

  it('is the first in a book that is not open, and in an empty list', () => {
    expect(openAtFirst(at(10_000, 50_100), {} as Book)).toBe(0);
    expect(openAtFirst([], book)).toBe(0);
  });
});
