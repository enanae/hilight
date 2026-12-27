// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { columnsOf, hiddenEdges, pageAt, pageStarts } from '../src/reader/vertical-pages';

/** Columns 30 px wide with 10 px between them, from 16 px in: [16, 46], [56, 86], ... */
const columns = (n: number) => Array.from({ length: n }, (_, i) => ({ from: 16 + i * 40, to: 46 + i * 40 }));

describe('whole pages of vertical text (story VR7)', () => {
  it('joins the ink of one column, a word and its reading beside it, into one', () => {
    expect(columnsOf([{ from: 10, to: 30 }, { from: 28, to: 36 }, { from: 50, to: 70 }])).toEqual([
      { from: 10, to: 36 },
      { from: 50, to: 70 },
    ]);
  });

  it('ends a page before the first column it cannot show whole', () => {
    // 200 px holds the columns ending at 46, 86, 126, 166; the one from 176 to 206 starts the next page.
    const starts = pageStarts(columns(10), 200);
    expect(starts[1]).toBe(166);
    expect(starts[1]! + 200).toBeGreaterThanOrEqual(206 + 120);
  });

  it('never cuts a column on any page', () => {
    const all = columns(40);
    const starts = pageStarts(all, 200);
    starts.forEach((start, page) => {
      const next = starts[page + 1] ?? Infinity;
      const shown = all.filter((column) => column.from >= start && column.from < next);
      for (const column of shown) expect(column.to).toBeLessThanOrEqual(start + 200 + 0.5);
    });
  });

  it('gives a column wider than the screen a page of its own', () => {
    const starts = pageStarts([{ from: 0, to: 30 }, { from: 40, to: 500 }, { from: 510, to: 540 }], 200);
    expect(starts.length).toBeGreaterThan(2);
    expect(new Set(starts).size).toBe(starts.length);
  });

  it('stops at the end of the scroll', () => {
    const starts = pageStarts(columns(10), 200, 220);
    expect(starts.at(-1)).toBeLessThanOrEqual(220 + 200);
    expect(starts.filter((start) => start >= 220).length).toBeLessThanOrEqual(1);
  });

  it('knows the page at a place', () => {
    expect(pageAt([0, 166, 326], 0)).toBe(0);
    expect(pageAt([0, 166, 326], 167)).toBe(1);
    expect(pageAt([0, 166, 326], 400)).toBe(2);
  });

  it('is on the last page at the end of the scroll, where that page starts past it (a chapter’s end on a spread)', () => {
    expect(pageAt([0, 840, 1660], 1600, 1600)).toBe(2);
    expect(pageAt([0, 840, 1660], 1500, 1600)).toBe(1);
  });

  it('cuts the pages both ways from the page the reader is on, with every column whole on one page', () => {
    const all = columns(40);
    for (const from of [646, 650, 656, 660]) {
      const starts = pageStarts(all, 200, Infinity, from);
      expect(starts[0]).toBe(0);
      expect(starts.some((start) => Math.abs(start - from) <= 40)).toBe(true);
      expect([...starts].sort((a, b) => a - b)).toEqual(starts);
      expect(new Set(starts).size).toBe(starts.length);
      starts.forEach((start, page) => {
        const next = starts[page + 1] ?? Infinity;
        for (const column of all.filter(({ to, from: at }) => to > start && at < next)) {
          expect(column.from).toBeGreaterThanOrEqual(start);
          expect(column.to).toBeLessThanOrEqual(Math.min(next, start + 200));
        }
      });
    }
  });

  it('starts a page exactly where the reader is, between two columns', () => {
    expect(pageStarts(columns(40), 200, Infinity, 650)).toContain(650);
    expect(pageStarts(columns(40), 200, Infinity, 656)).toContain(656);
    // 1 px into the column before, which rounding can leave: just after that column.
    expect(pageStarts(columns(40), 200, Infinity, 645)).toContain(646);
  });

  it('counts empty paper that stands for text left out as the pages that text fills', () => {
    const paper = [{ from: 0, to: 2000 }, ...columns(10).map(({ from, to }) => ({ from: from + 2000, to: to + 2000 }))];
    const starts = pageStarts(paper, 200, Infinity, 2006);
    expect(starts.indexOf(2006)).toBeGreaterThanOrEqual(10);
    expect(starts.indexOf(2006)).toBeLessThanOrEqual(12);
  });

  it('hides the next page’s column past the page’s end, and on a last page the page before’s', () => {
    const all = columns(10);
    const starts = pageStarts(all, 200);
    // Page 0 shows up to 200; the next page's first column starts at 176.
    expect(hiddenEdges(starts, all, 0, 0, 200).left).toBe(24);
    // A last page the scroller cannot reach the start of: what lies right of its start is hidden.
    expect(hiddenEdges([0, 166], all, 1, 150, 200).right).toBe(16);
  });
});

import { bookPage } from '../src/app/vertical-foot';

describe('the page through the book (story VR10): bookPage() adds up the pages Contents shows (chapterPages)', () => {
  it('counts the story as the sum of its chapters’ pages, and the page on screen among them', () => {
    const chapters = [11, 11, 11];
    expect(bookPage(chapters, { chapter: 0, page: 1 }, 0)).toEqual({ at: 1, of: 33 });
    expect(bookPage(chapters, { chapter: 1, page: 3 }, 0.4)).toEqual({ at: 14, of: 33 });
    expect(bookPage(chapters, { chapter: 2, page: 11 }, 1)).toEqual({ at: 33, of: 33 });
  });

  it('follows how far through the story outside a chapter it can measure', () => {
    expect(bookPage([100, 140], null, 0.05)).toEqual({ at: 13, of: 240 });
    expect(bookPage([100, 140], null, 1)).toEqual({ at: 240, of: 240 });
  });

  it('says nothing while the book is not measured', () => {
    expect(bookPage([], null, 0.5)).toBeNull();
    expect(bookPage([10], null, null)).toBeNull();
  });
});

import { cardBetweenColumns } from '../src/reader/vertical-pages';

describe('a card beside a column (story VR11)', () => {
  // Gaps every 40 px from 100 to 500; the rightmost column ends at 520.
  const columns = { gaps: [100, 140, 180, 220, 260, 300, 340, 380, 420, 460, 500], end: 520 };

  it('puts both edges in gaps between columns', () => {
    const card = cardBetweenColumns({ left: 135, width: 300 }, 130, columns, 240);
    expect(card.left).toBe(140);
    expect(columns.gaps).toContain(card.left + card.width);
    expect(card.width).toBeGreaterThanOrEqual(240);
    expect(card.width).toBeLessThanOrEqual(300);
  });

  it('lets the far edge stand in the margin past the last column', () => {
    expect(cardBetweenColumns({ left: 425, width: 300 }, 418, columns, 240)).toEqual({ left: 420, width: 300 });
  });
});
