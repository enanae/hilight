/** @vitest-environment jsdom */
// R21 B (lucia-8): at a chapter's end, Practice's start counts the same next chapter as the chapter end, worked out
// once, so the two figures cannot differ (79% at the chapter end, 78% "next 28 pages" in Practice a minute later).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '../src/types';

const place = vi.hoisted(() => ({ screensLeft: 0 as number | null, fraction: 0.97 }));

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      position: () => ({ scrollFraction: place.fraction }),
      headedFor: () => null,
      screensLeft: () => place.screensLeft,
      firstWordOnScreen: () => null,
    },
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
  };
});

const { reader } = await import('../src/app/book-reader');
const { nextChapter, pagesAheadNow, readinessOf, scopeOf } = await import('../src/app/warm-up');
const { DEFAULT_LEVELS } = await import('../src/levels/config');

// A long chapter (2,000 words, so 60 are left at 97%) and the next one.
const long = Array.from({ length: 400 }, () => 'El perro come pan hoy.').join(' ');
const book: Book = {
  title: 'El reloj',
  author: '',
  language: 'es',
  toc: [
    { label: 'IX. El reloj parado', location: { sectionIndex: 0, fragment: null }, children: [] },
    { label: 'X. La escalera', location: { sectionIndex: 1, fragment: null }, children: [] },
  ],
  sectionCount: 2,
  section: async () => ({ index: 0, html: '', css: '' }) as never,
  textBlocks: async (i: number) => (i === 0 ? [long, long, long, long, long] : ['Subió la escalera sin prisa. En el rellano se detuvo.']),
  resolve: () => null,
  close: () => {},
};

beforeEach(() => {
  (reader.book as { value: Book | null }).value = book;
  (reader.sectionIndex as { value: number }).value = 0;
});

describe("Practice's pages ahead at a chapter's end", () => {
  it('are the next chapter the chapter end counted, the very same scan', async () => {
    place.screensLeft = 0;
    const atEnd = await nextChapter(book, 'es', 0);
    const practice = await pagesAheadNow('es');
    expect(practice).toBe(atEnd);
    expect(practice?.kind).toBe('next');
    expect(practice?.label).toBe('X. La escalera');
    expect(readinessOf(practice!, DEFAULT_LEVELS, 0)).toEqual(readinessOf(atEnd!, DEFAULT_LEVELS, 0));
  });

  it("are, on the next chapter's first page, that chapter as its chapter end counted it", async () => {
    const atEnd = await nextChapter(book, 'es', 0);
    (reader.sectionIndex as { value: number }).value = 1;
    place.screensLeft = 3;
    place.fraction = 0;
    expect(await pagesAheadNow('es')).toBe(atEnd);
    place.fraction = 0.97;
  });

  it('are the rest of the chapter while screens of it are left, and say the pages they take', async () => {
    place.screensLeft = 6;
    place.fraction = 0.5;
    const rest = await pagesAheadNow('es');
    expect(rest?.kind).toBe('rest');
    // At most four of the reader's pages (here printed pages of 1,500 characters, the screen not measured).
    expect(rest?.pages).toBe(4);
    expect(scopeOf(rest!)).toBe('on the next 4 pages');
    place.fraction = 0.97;
  });
});
