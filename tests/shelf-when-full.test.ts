// @vitest-environment node
// The shelf of books (src/vocab/db.ts) when the device has no room for another book, and small changes to its entries.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDatabases, saveBook, setShelfLanguages, shelfBookFile, shelfBooks } from '../src/vocab/db';

const bookOf = (title: string, text = title) => ({ id: title, name: `${title}.epub`, title, author: '', language: 'es', sectionIndex: 0, scrollFraction: 0, file: new Blob([text]) });
const titles = async () => (await shelfBooks()).map((book) => book.title);

/** The device refuses a book's bytes this many times, as a full one does. */
function refuseBytes(times: number, error = new DOMException('The quota has been exceeded.', 'QuotaExceededError')): void {
  const put = IDBObjectStore.prototype.put;
  let left = times;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
    if (String(key).startsWith('data:') && left-- > 0) throw error;
    return put.call(this, value, key);
  });
}

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  for (const title of ['Uno', 'Dos', 'Tres']) await saveBook(bookOf(title));
});

afterEach(() => vi.restoreAllMocks());

describe('a book opened on a full device', () => {
  it('takes the place of the books opened longest ago, one at a time, and names them', async () => {
    refuseBytes(2);
    expect((await saveBook(bookOf('Cuatro'))).removed).toEqual(['Uno', 'Dos']);
    expect(await titles()).toEqual(['Cuatro', 'Tres']);
    expect(await shelfBookFile('Uno')).toBeNull();
  });

  it('is refused with the error when no other book is left to go', async () => {
    refuseBytes(Infinity);
    await expect(saveBook(bookOf('Cuatro'))).rejects.toMatchObject({ name: 'QuotaExceededError' });
  });

  it('takes no other book off the shelf when it is refused for another reason than room', async () => {
    refuseBytes(Infinity, new DOMException('Refused.', 'UnknownError'));
    await expect(saveBook(bookOf('Cuatro'))).rejects.toMatchObject({ name: 'UnknownError' });
    expect(await titles()).toEqual(['Tres', 'Dos', 'Uno']);
  });
});

describe('the books on the shelf', () => {
  it('are two when two files of the same length and title differ, and one when they are the same', async () => {
    expect((await saveBook(bookOf('Uno', 'Una'))).id).toBe('Uno\n2');
    expect((await saveBook(bookOf('Uno', 'Uno'))).id).toBe('Uno');
    expect(await titles()).toEqual(['Uno', 'Uno', 'Tres', 'Dos']);
  });

  it('take the language the reader chose for them, and say whether any changed', async () => {
    expect(await setShelfLanguages(new Map([['Dos', 'gl'], ['Another book', 'fr']]))).toBe(true);
    expect(await setShelfLanguages(new Map([['Dos', 'gl']]))).toBe(false);
    expect((await shelfBooks()).map((book) => book.language)).toEqual(['es', 'gl', 'es']);
  });
});
