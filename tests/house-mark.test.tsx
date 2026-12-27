// @vitest-environment jsdom
/** The house at the top of the reading screen: which books stand in it, and how they are drawn (HouseMark.tsx, RunningHead.tsx). */
import { render } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { coverHue } from '../src/app/components/BookCover';
import { BooksHouse } from '../src/app/components/HouseMark';
import { houseHues } from '../src/app/components/RunningHead';
import { SHELF_MAX, type ShelfBook } from '../src/vocab/db';

const shelfBook = (title: string, firstOpenedAt: number): ShelfBook => ({ id: title, name: `${title}.epub`, title, author: '', language: 'es', firstOpenedAt }) as ShelfBook;

describe('the books in the house', () => {
  it('are the books on the shelf, in the colours of their covers and in the order they first came there', () => {
    expect(houseHues([shelfBook('Rayuela', 2), shelfBook('Momo', 1)], 'Rayuela')).toEqual([coverHue('Momo'), coverHue('Rayuela')]);
  });

  it('leave out the texts the reader pasted', () => {
    expect(houseHues([{ ...shelfBook('A message', 2), pasted: true }, shelfBook('Momo', 1)], 'A message')).toEqual([coverHue('Momo')]);
  });

  it('is the open book when the browser had no room to keep any', () => {
    expect(houseHues([], 'Momo')).toEqual([coverHue('Momo')]);
  });

  it('are none with no book', () => {
    expect(houseHues([], null)).toEqual([]);
  });
});

describe('the drawing', () => {
  const host = document.createElement('div');
  afterEach(() => render(null, host));
  const draw = (count: number) => {
    render(<BooksHouse hues={Array.from({ length: count }, (_, i) => i * 40)} />, host);
    const width = Number(host.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2]);
    /** Every x of every book's cover. */
    const across = [...host.querySelectorAll('.house-cover')].flatMap((cover) => [...cover.getAttribute('d')!.matchAll(/(-?[\d.]+) -?[\d.]+/g)].map((pair) => Number(pair[1])));
    return { width, books: host.querySelectorAll('.house-cover').length, across };
  };

  it('has every book the shelf can hold inside its walls', () => {
    for (let count = 1; count <= SHELF_MAX; count++) {
      const { width, books, across } = draw(count);
      expect(books).toBe(count);
      expect(Math.min(...across)).toBeGreaterThan(1);
      expect(Math.max(...across)).toBeLessThan(width - 2);
    }
  });

  it('is as wide for one, two and three books, and wider for more', () => {
    const widths = [1, 2, 3, 4, 5, 6].map((count) => draw(count).width);
    expect(widths[1]).toBe(widths[0]);
    expect(widths[2]).toBe(widths[0]);
    expect(widths[3]).toBeGreaterThan(widths[2]!);
    expect(widths[5]).toBeGreaterThan(widths[4]!);
  });

  it('gives a book that stands alone a title, so that it does not look like a door', () => {
    draw(1);
    expect(host.querySelectorAll('.house-spine')).toHaveLength(2);
    draw(2);
    expect(host.querySelectorAll('.house-spine')).toHaveLength(2);
  });
});
