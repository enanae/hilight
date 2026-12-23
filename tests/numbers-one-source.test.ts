/**
 * Each number that more than one screen shows comes from one function (docs/numbers.md): these tests name it and the
 * screens that read it, and check the cases where two screens used to disagree.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/app/book-reader', () => ({ reader: {}, chunkSource: { patterns: () => null } }));
import { pagesLeftText } from '../src/app/chapter-place';
import { chapterPages, entryFacts, pagesAfter, roundPagesUp, wholePages } from '../src/app/contents';
import { bookKnownShare } from '../src/app/known-share';
import { bookFinished, readShareText } from '../src/app/shelf';
import { storyShareAt } from '../src/app/story-share';
import { compareShares } from '../src/vocab/compare-books';
import { percentOf } from '../src/app/percent';
import type { TocItem } from '../src/types';

const entry = (label: string, sectionIndex: number, children: TocItem[] = []): TocItem => ({ label, location: { sectionIndex, fragment: null }, children }) as TocItem;

describe('pages left in this chapter: entryFacts and pagesLeftOnScreen round with roundPagesUp, and the bottom bar, Contents and the warm-up read them', () => {
  it('counts the pages after the one on screen, so a chapter of 3 pages says "2 pages left" on its first', () => {
    expect(wholePages(2.4)).toBe(3);
    expect(pagesAfter(2.4)).toBe(2);
    expect(pagesAfter(0.7)).toBe(0);
    expect(roundPagesUp(2.03)).toBe(3);
    expect(roundPagesUp(2.015)).toBe(2);
  });

  it('works out "Your place" after a jump the same way as "You are here"', () => {
    const toc = [entry('Uno', 0), entry('Dos', 1)];
    const facts = entryFacts(toc, [3600, 3000], { currentKey: '0', progress: 0, read: new Set(), story: null, charsPerPage: 1500 });
    // 3,600 characters are 2.4 pages: "3 pages" in Contents, "2 pages left" on its first page.
    expect(facts.get('0')).toMatchObject({ pages: 3, pagesLeft: 2 });
    expect(pagesLeftText(facts.get('0')!.pagesLeft!)).toBe('2 pages left');
    expect(pagesLeftText(1)).toBe('1 page left');
    expect(pagesLeftText(0)).toBe('Last page');
  });
});

describe('a chapter’s or book’s length in pages: chapterPages, read by Contents and the vertical foot', () => {
  it('adds up the pages Contents shows: 20 chapters of 10.3 pages are 220 pages, not 206', () => {
    const toc = Array.from({ length: 20 }, (_, i) => entry(`Capítulo ${i + 1}`, i));
    const keys = toc.map((_, i) => String(i));
    const pages = chapterPages(keys, toc, Array.from({ length: 20 }, () => 10.3 * 1500), { currentKey: null, progress: 0, read: new Set(), story: null, charsPerPage: 1500 });
    expect(pages.reduce((a, b) => a + b, 0)).toBe(220);
  });

  it('counts a file of several chapters once, as Contents gives them no length of their own', () => {
    const toc = [entry('Peter Rabbit', 0), entry('Tom Kitten', 0), entry('Jemima', 1)];
    const pages = chapterPages(['0', '1', '2'], toc, [4500, 3000], { currentKey: null, progress: 0, read: new Set(), story: null, charsPerPage: 1500 });
    expect(pages).toEqual([3, 0, 2]);
  });
});

describe('how far through the story: readShareText, read by Home, the Recent books tile and the bottom bar', () => {
  it('says "Under 1%" once begun and below 1%, never "0%"', () => {
    expect(readShareText(0.004)).toBe('Under 1%');
    expect(readShareText(0)).toBe('0%');
    expect(readShareText(0.736)).toBe('73%');
  });

  it('counts a word page’s sentence over the story too (storyShareAt), as "% read" does', () => {
    // Four sections of a quarter each; the story starts at the second.
    const starts = [0, 0.25, 0.5, 0.75, 1];
    const edges = { start: { sectionIndex: 1, textOffset: 0, share: 0 }, end: 'file' as const };
    expect(percentOf(storyShareAt(0.25, starts, edges))).toBe(0);
    expect(percentOf(storyShareAt(0.625, starts, edges))).toBe(50);
    expect(percentOf(storyShareAt(0.625, starts, null))).toBe(62);
  });
});

describe('finished: bookFinished, read by Home, the Recent books tile and the bottom bar', () => {
  it('is the reading record’s, and stays when the reader goes back', () => {
    expect(bookFinished({ read: [], finished: true }, 0)).toBe(true);
    expect(bookFinished({ read: [] }, 1)).toBe(false);
  });

  it('for a book kept before the record, is 100% rounded down: 99.5% is not finished', () => {
    const legacy = { read: [], legacy: { sectionIndex: 0, scrollFraction: 0 } };
    expect(bookFinished(legacy, 0.995)).toBe(false);
    expect(bookFinished(legacy, 1)).toBe(true);
    expect(bookFinished(undefined, null)).toBe(false);
  });
});

describe('words known in this book as a share of its text: bookKnownShare, read by the bottom bar, Vocabulary, the book end, Sort’s round end and the start page', () => {
  it('counts running words at Known, and rounds with percent.ts: 29 of 100 is 29%, at the book end too', () => {
    const words = new Map([
      ['known', 29],
      ['other', 71],
    ]);
    const share = bookKnownShare(words, 'es', (word) => (word === 'known' ? 2 : 0));
    expect(percentOf(share)).toBe(29);
  });

  it('compares two books in the whole percents the cover shows (compareShares)', () => {
    // 0.29 and 0.33 differ by 4 points on the cover: not "about as hard".
    expect(compareShares(0.33, 0.29)).toBe('easier');
    expect(compareShares(0.32, 0.29)).toBe('like');
  });
});
