// @vitest-environment node
// RT8: the shelf keeps its covers in a fixed order, and offers the language's starter book beside a lone book.
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/app/open-book', () => ({ closeBook: vi.fn(), openShelfBook: vi.fn(), openBookFile: vi.fn() }));
vi.mock('../src/app/book-reader', () => ({ reader: {} }));
import { inShelfOrder, starterOnShelf } from '../src/app/components/RunningHead';
import type { ShelfBook } from '../src/vocab/db';

const book = (id: string, openedAt: number, firstOpenedAt?: number, name = `${id}.epub`): ShelfBook =>
  ({ id, name, title: id, author: '', language: 'es', sectionIndex: 0, scrollFraction: 0, openedAt, firstOpenedAt }) as ShelfBook;

describe('the shelf order (RT8)', () => {
  it('is the order the books first came, whichever was opened last', () => {
    // The store keeps the last opened first.
    const books = [book('b', 30, 20), book('a', 25, 10), book('c', 22, 21)];
    expect(inShelfOrder(books).map((b) => b.id)).toEqual(['a', 'b', 'c']);
    const reopened = [book('a', 40, 10), book('b', 30, 20), book('c', 22, 21)];
    expect(inShelfOrder(reopened).map((b) => b.id)).toEqual(['a', 'b', 'c']);
  });

  it('puts books kept before the first opening was saved first, in the order they were', () => {
    expect(inShelfOrder([book('new', 50, 40), book('old1', 30), book('old2', 20)]).map((b) => b.id)).toEqual(['old1', 'old2', 'new']);
  });
});

describe('the starter book on a shelf of one (RT8)', () => {
  it('is offered beside a single book of the language', () => {
    expect(starterOnShelf([book('mine', 1, 1)], 'es')?.file).toBe('es.epub');
  });
  it('is not offered when the single book is the starter, or with two books', () => {
    expect(starterOnShelf([book('s', 1, 1, 'es.epub')], 'es')).toBeNull();
    expect(starterOnShelf([book('a', 1, 1), book('b', 2, 2)], 'es')).toBeNull();
  });
});
