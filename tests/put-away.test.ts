/**
 * Safari keeps a page that the reader left, frozen, with its unfinished transactions. HiLight opened anew in the same
 * tab then waited for them for ever: "Opening the book" (iPhone simulator, 26 Dec 2026). Now nothing is left that needs
 * the page, and nothing that was being saved is lost. A frozen page runs no code; here, it is only not waited for.
 */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearBook, getAllWords, loadBook, removeShelfBook, renameOpenShelfBook, saveBook, saveBookPosition, shelfBooks } from '../src/vocab/db';
import { createVocabulary } from '../src/vocab/vocabulary';
import { connectionLost } from '../src/storage';

const go = (type: 'pagehide' | 'pageshow', persisted = true) => {
  const event = new Event(type);
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
};

interface Begun {
  mode: string;
  end?: string;
}

/** Every transaction begun from now on, and how each ended. `atFirst` runs in the turn after the first one of a mode. */
function transactionsBegun(atFirst?: { mode: string; run: () => void }): Begun[] {
  const begun: Begun[] = [];
  const begin = IDBDatabase.prototype.transaction;
  vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...given) {
    const transaction = begin.apply(this, given);
    const one: Begun = { mode: transaction.mode };
    if (one.mode === atFirst?.mode && begun.every(({ mode }) => mode !== one.mode)) queueMicrotask(atFirst.run);
    for (const end of ['complete', 'abort']) transaction.addEventListener(end, () => (one.end = end));
    begun.push(one);
    return transaction;
  });
  // The databases are opened afresh, so that the open ones are followed too.
  connectionLost();
  return begun;
}

const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const aBook = { id: 'casa', name: 'casa.epub', title: 'La casa', author: '', language: 'es', sectionIndex: 0, scrollFraction: 0, file: new Blob(['x']) };
const many = Array.from({ length: 600 }, (_, i) => ({ language: 'es', word: `palabra${i}`, level: 2 as const }));
const pause = () => new Promise((done) => setTimeout(done, 40));

beforeEach(() => {
  localStorage.clear();
  connectionLost();
  indexedDB = new IDBFactory();
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(safari);
});
afterEach(() => {
  go('pageshow');
  vi.restoreAllMocks();
});

describe('a page that Safari puts away', () => {
  it('ends a save that reads first, and makes it again when it is shown', async () => {
    await saveBook(aBook);
    const begun = transactionsBegun({ mode: 'readwrite', run: () => go('pagehide') });
    const saving = saveBookPosition(3, 0.5, 0.4, null, undefined, 'casa');
    await vi.waitFor(() => expect(begun[0]!.end).toBe('abort'));
    await pause();
    expect(begun).toHaveLength(1);

    go('pageshow');
    await saving;
    expect(await shelfBooks()).toMatchObject([{ id: 'casa', sectionIndex: 3, progress: 0.4 }]);
  });

  it('leaves the place for the next page, and an older one never replaces a later one', async () => {
    await saveBook(aBook);
    const begun = transactionsBegun();
    go('pagehide');
    await saveBookPosition(3, 0.5, 0.4, null, undefined, 'casa');
    expect(begun).toHaveLength(0);
    go('pageshow');
    expect(await shelfBooks()).toMatchObject([{ id: 'casa', sectionIndex: 3, progress: 0.4 }]);

    go('pagehide');
    await saveBookPosition(4, 0.5, 0.5, null, undefined, 'casa');
    go('pageshow');
    await saveBookPosition(5, 0.5, 0.6, null, undefined, 'casa');
    expect(await shelfBooks()).toMatchObject([{ id: 'casa', sectionIndex: 5, progress: 0.6 }]);
  });

  it('finishes a level being saved, and one saved as the page is left', async () => {
    const vocab = createVocabulary();
    await vocab.load('es');
    const begun = transactionsBegun({ mode: 'readwrite', run: () => go('pagehide') });
    const first = vocab.set('es', [{ word: 'casa', level: 2 }]);
    await vi.waitFor(() => expect(begun.some(({ mode }) => mode === 'readwrite')).toBe(true));
    const second = vocab.set('es', [{ word: 'perro', level: 3 }]);
    await Promise.all([first, second]);
    await vi.waitFor(async () => expect((await getAllWords()).map(({ word }) => word).sort()).toEqual(['casa', 'perro']));
    expect(begun.filter(({ mode, end }) => mode === 'readwrite' && end !== 'complete')).toEqual([]);
  });

  it('neither ends nor makes again a long save of levels, which could replace a level given in the page opened anew', async () => {
    const vocab = createVocabulary();
    await vocab.load('es');
    const begun = transactionsBegun({ mode: 'readwrite', run: () => go('pagehide') });
    await vocab.set('es', many.map(({ word }) => ({ word, level: 4 as const })));
    const anew = createVocabulary();
    await anew.load('es');
    await anew.set('es', [{ word: 'palabra1', level: 1 }]);
    go('pageshow');
    await pause();
    const stored = new Map((await getAllWords()).map(({ word, level }) => [word, level]));
    expect([stored.get('palabra1'), stored.get('palabra2')]).toEqual([1, 4]);
    expect(begun.filter(({ mode }) => mode === 'readwrite').map(({ end }) => end)).toEqual(['complete', 'complete']);
  });

  it.each([
    ['renamed', () => renameOpenShelfBook('Old name')],
    ['left at a place', () => saveBookPosition(3, 0.5, 0.4, null, undefined, 'casa')],
    ['taken off the shelf', () => removeShelfBook('casa')],
    ['closed', () => clearBook('faro')],
  ])('leaves a book alone that was %s before, and opened in the page opened anew', async (_, change) => {
    await saveBook(aBook);
    const begun = transactionsBegun({ mode: 'readwrite', run: () => go('pagehide') });
    const changing = change();
    await vi.waitFor(() => expect(begun[0]!.end).toBe('abort'));

    vi.resetModules();
    const anew = await import('../src/vocab/db');
    await anew.saveBook({ ...aBook, sectionIndex: 7 });
    go('pageshow');
    await changing;
    expect(await shelfBooks()).toMatchObject([{ id: 'casa', title: 'La casa', sectionIndex: 7 }]);
    expect(await loadBook()).not.toBeNull();
  });

  it('never gives the title typed for one book to another, opened in the page opened anew', async () => {
    await saveBook(aBook);
    const begun = transactionsBegun({ mode: 'readwrite', run: () => go('pagehide') });
    const renaming = renameOpenShelfBook('My house');
    await vi.waitFor(() => expect(begun[0]!.end).toBe('abort'));

    vi.resetModules();
    const anew = await import('../src/vocab/db');
    await anew.saveBook({ ...aBook, id: 'faro', title: 'El faro', file: new Blob(['y']) });
    go('pageshow');
    await renaming;
    expect((await shelfBooks()).map(({ title }) => title)).toEqual(['El faro', 'La casa']);
  });

  it('leaves no place for a book it cannot name, and one it names goes on that book though another is open', async () => {
    await saveBook(aBook);
    await saveBook({ ...aBook, id: 'faro', title: 'El faro', file: new Blob(['y']) });
    go('pagehide');
    await saveBookPosition(3, 0.5, 0.4);
    go('pageshow');
    expect((await shelfBooks()).map(({ id, sectionIndex }) => [id, sectionIndex])).toEqual([['faro', 0], ['casa', 0]]);

    go('pagehide');
    await saveBookPosition(3, 0.5, 0.4, null, undefined, 'casa');
    go('pageshow');
    expect((await shelfBooks()).map(({ id, sectionIndex }) => [id, sectionIndex])).toEqual([['faro', 0], ['casa', 3]]);
  });

  it('lets a read end with its answer', async () => {
    await saveBook(aBook);
    const begun = transactionsBegun({ mode: 'readonly', run: () => go('pagehide') });
    const reading = shelfBooks();
    expect(await reading).toHaveLength(1);
    expect(begun).toHaveLength(1);
  });

  it.each([
    ['the page is closed for good', safari, false],
    ['the browser is Chrome', chrome, true],
  ])('leaves every save alone when %s', async (_, agent, persisted) => {
    await saveBook(aBook);
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent);
    const begun = transactionsBegun({ mode: 'readwrite', run: () => go('pagehide', persisted) });
    const saving = saveBookPosition(3, 0.5, 0.4, null, undefined, 'casa');
    await saving;
    expect(begun.map(({ end }) => end)).toEqual(['complete']);
  });
});
