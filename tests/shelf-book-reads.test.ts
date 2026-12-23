/** The read of a shelf book, kept beside the book (src/app/keep-book-reads.ts, 22 Dec 2026): when it is used again, and when it goes. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keepBookReads } from '../src/app/keep-book-reads';
import { openOnShelf } from '../src/app/shelf';
import { spaceParts } from '../src/app/space';
import * as version from '../src/app/this-version';
import type { Book } from '../src/types';
import { BookRead } from '../src/vocab/book-read';
import { removeShelfBook, saveBook, shelfBooks, shelfBookReadBytes } from '../src/vocab/db';
import { keptReads } from '../src/vocab/kept-reads';
import { readOf } from './read-of';

const read = readOf([['La casa de Rosa.', 'Vino el gato.']], 'es').toKeep();
const file = (text: string) => new Blob([text]);
const book = (title: string) => ({ title }) as Book;

/** Put a book on the shelf and open it, as open-book.ts does. */
async function open(title: string): Promise<Book> {
  const { id } = await saveBook({ id: title, name: title, title, author: '', language: 'es', sectionIndex: 0, scrollFraction: 0, file: file(title) });
  const opened = book(title);
  openOnShelf.value = { book: opened, id };
  return opened;
}

beforeEach(async () => {
  for (const { id } of await shelfBooks()) await removeShelfBook(id);
  openOnShelf.value = null;
  keepBookReads();
});

describe("a shelf book's kept read", () => {
  it('comes back as it was, for the same language and word splitting only', async () => {
    const opened = await open('Uno');
    await keptReads.keep(opened, 'es', 'browser 1', read);
    const found = await keptReads.find(opened, 'es', 'browser 1');
    expect([...new BookRead('es', found!).words]).toEqual([...new BookRead('es', read).words]);
    expect(await keptReads.find(opened, 'pt', 'browser 1')).toBeNull();
    expect(await keptReads.find(opened, 'es', 'browser 2')).toBeNull();
  });

  it('is not used by a version of the app that splits text otherwise, nor in another version of the browser', async () => {
    const opened = await open('Uno');
    await keptReads.keep(opened, 'es', 'browser 1', read);
    const newer = vi.spyOn(version, 'splittingCode').mockReturnValue('another');
    expect(await keptReads.find(opened, 'es', 'browser 1')).toBeNull();
    newer.mockRestore();
    const browser = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Another browser');
    expect(await keptReads.find(opened, 'es', 'browser 1')).toBeNull();
    browser.mockRestore();
    expect(await keptReads.find(opened, 'es', 'browser 1')).not.toBeNull();
  });

  it('is none for a book that is on no shelf', async () => {
    const elsewhere = book('Dos');
    await keptReads.keep(elsewhere, 'es', 'browser 1', read);
    expect(await keptReads.find(elsewhere, 'es', 'browser 1')).toBeNull();
  });

  it('goes with its book, and leaves none behind for a book taken off the shelf meanwhile', async () => {
    const opened = await open('Uno');
    await keptReads.keep(opened, 'es', 'browser 1', read);
    await removeShelfBook('Uno');
    expect(await shelfBookReadBytes('Uno')).toBe(0);
    await keptReads.keep(opened, 'es', 'browser 1', read);
    expect(await shelfBookReadBytes('Uno')).toBe(0);
  });

  it("counts in the book's room in Settings", async () => {
    const opened = await open('Uno');
    const sizeOf = async () => (await spaceParts()).find((part) => part.key === 'book:Uno')!.bytes;
    const before = await sizeOf();
    await keptReads.keep(opened, 'es', 'browser 1', read);
    expect(await sizeOf()).toBe(before + (await shelfBookReadBytes('Uno')));
    expect(await shelfBookReadBytes('Uno')).toBeGreaterThan(100);
  });

  it('makes room for a new book before any book does', async () => {
    await keptReads.keep(await open('Uno'), 'es', 'browser 1', read);
    // Full while the read is kept.
    const put = IDBObjectStore.prototype.put;
    const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      if (key === 'data:Dos' && full.mock.calls.filter(([, k]) => k === 'data:Dos').length === 1) throw new DOMException('full', 'QuotaExceededError');
      return put.call(this, value, key);
    });
    const { removed } = await saveBook({ id: 'Dos', name: 'Dos', title: 'Dos', author: '', language: 'es', sectionIndex: 0, scrollFraction: 0, file: file('Dos') });
    full.mockRestore();
    expect(removed).toEqual([]);
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['Dos', 'Uno']);
    expect(await shelfBookReadBytes('Uno')).toBe(0);
  });
});
