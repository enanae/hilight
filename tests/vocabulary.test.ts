import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearBook,
  closeDatabases,
  getDefinitionFrom,
  getLemmas,
  loadBook,
  removeShelfBook,
  shelfBookFile,
  shelfBooks,
  PASTED_MAX,
  SHELF_MAX,
  putDefinition,
  putLemmas,
  saveBook,
  saveBookPosition,
  saveBookStart,
  saveBookWords,
  bookWordsOf,
  saveStartPageWords,
  startPageWords,
} from '../src/vocab/db';
import { createVocabulary, undoSet } from '../src/vocab/vocabulary';
import type { DictionaryEntry } from '../src/types';

/** The entry kept under `source` alone, or null. */
const getDefinition = async (language: string, word: string, source: string) => (await getDefinitionFrom(language, word, [source]))?.entry ?? null;

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
});

describe('vocabulary', () => {
  it('reports level 0 for unsaved words and unloaded languages', async () => {
    const vocab = createVocabulary();
    expect(vocab.level('es', 'hola')).toBe(0);
    await vocab.load('es');
    expect(vocab.level('es', 'hola')).toBe(0);
    expect(vocab.saved('es')).toEqual([]);
  });

  it('sets levels and reads them synchronously', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'hola', level: 1 }, { word: 'adios', level: 2 }]);
    expect(vocab.level('es', 'hola')).toBe(1);
    expect(vocab.level('es', 'adios')).toBe(2);
    expect(vocab.level('fr', 'hola')).toBe(0);
    expect(vocab.saved('es')).toEqual([{ word: 'hola', level: 1 }, { word: 'adios', level: 2 }]);
  });

  it('undoSet puts back the earlier date with the level, and no date where there was none (R22)', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'hola', level: 1, changed: 1000 }, { word: 'gato', level: 2 }], { exact: true, dated: true });
    const previous = await vocab.set('es', [{ word: 'hola', level: 3 }, { word: 'gato', level: 3 }, { word: 'sol', level: 1 }]);
    expect(vocab.changedAt('es', 'hola')).toBeGreaterThan(1000);
    await undoSet(vocab, 'es', previous)();
    expect(vocab.saved('es')).toEqual([{ word: 'hola', level: 1 }, { word: 'gato', level: 2 }]);
    expect(vocab.changedAt('es', 'hola')).toBe(1000);
    expect(vocab.changedAt('es', 'gato')).toBeUndefined();
    expect(vocab.exportRows('es')).toEqual([{ language: 'es', word: 'hola', level: 1, changed: 1000 }, { language: 'es', word: 'gato', level: 2 }]);
  });

  it('returns previous levels that undo the call', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'hola', level: 1 }]);
    const at = vocab.changedAt('es', 'hola')!;
    const undo = await vocab.set('es', [{ word: 'hola', level: 2 }, { word: 'gato', level: 1 }]);
    // Each earlier level carries its date, so that an undo can put it back (R22, stefan-1).
    expect(undo).toEqual([{ word: 'hola', level: 1, changed: at }, { word: 'gato', level: 0 }]);
    await vocab.set('es', undo);
    expect(vocab.saved('es')).toEqual([{ word: 'hola', level: 1 }]);
  });

  it('forgets a word at level 0', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'hola', level: 2 }]);
    await vocab.set('es', [{ word: 'hola', level: 0 }]);
    expect(vocab.level('es', 'hola')).toBe(0);
    expect(vocab.exportRows('es')).toEqual([]);

    const fresh = createVocabulary();
    await fresh.load('es');
    expect(fresh.saved('es')).toEqual([]);
  });

  it('persists across instances', async () => {
    await createVocabulary().set('es', [{ word: 'hola', level: 2 }]);
    const fresh = createVocabulary();
    await fresh.load('es');
    expect(fresh.level('es', 'hola')).toBe(2);
  });

  it('shares one read between concurrent loads', async () => {
    const vocab = createVocabulary();
    await Promise.all([vocab.load('es'), vocab.load('es')]);
    await vocab.load('es');
    expect(vocab.saved('es')).toEqual([]);
  });

  it('notifies once per call, only with what changed', async () => {
    const vocab = createVocabulary();
    const listener = vi.fn();
    vocab.subscribe(listener);
    await vocab.set('es', [{ word: 'a', level: 1 }, { word: 'b', level: 2 }]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      language: 'es',
      entries: [{ word: 'a', level: 1 }, { word: 'b', level: 2 }],
      before: [{ word: 'a', level: 0 }, { word: 'b', level: 0 }],
    });
  });

  it('skips unchanged entries and does not notify when nothing changed', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'a', level: 1 }]);
    const listener = vi.fn();
    vocab.subscribe(listener);
    expect(await vocab.set('es', [{ word: 'a', level: 1 }, { word: 'zzz', level: 0 }])).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('stops notifying after unsubscribe', async () => {
    const vocab = createVocabulary();
    const listener = vi.fn();
    const unsubscribe = vocab.subscribe(listener);
    unsubscribe();
    await vocab.set('es', [{ word: 'a', level: 1 }]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('stores rows in the shape the old app used', async () => {
    await createVocabulary().set('es', [{ word: 'hola', level: 2 }]);
    const db = await openDB('hilight-vocab', 3);
    expect(db.version).toBe(3);
    expect(Array.from(db.objectStoreNames).sort()).toEqual(['definition-cache', 'lemma-cache', 'words']);
    // The old shape, with the date of the last change added (story VT3), which the old app ignores.
    expect(await db.getAll('words')).toEqual([{ language: 'es', word: 'hola', level: 2, changed: expect.any(Number) }]);
    expect(await db.getAllFromIndex('words', 'by_level', ['es', 2])).toHaveLength(1);
    db.close();
  });

  it('reads rows written by the old app', async () => {
    const old = await openDB('hilight-vocab', 3, {
      upgrade(db) {
        const words = db.createObjectStore('words', { keyPath: ['language', 'word'] });
        words.createIndex('by_language', 'language');
        words.createIndex('by_level', ['language', 'level']);
        db.createObjectStore('lemma-cache', { keyPath: ['language', 'word'] }).createIndex('by_language', 'language');
        db.createObjectStore('definition-cache', { keyPath: ['language', 'word'] });
      },
    });
    await old.put('words', { language: 'es', word: 'hola', level: 1 });
    old.close();

    const vocab = createVocabulary();
    await vocab.load('es');
    expect(vocab.level('es', 'hola')).toBe(1);
  });
});

describe('importRows', () => {
  it('rejects a value that is not an array', async () => {
    await expect(createVocabulary().importRows({ language: 'es' })).rejects.toThrow();
  });

  it('stores valid rows, skips invalid ones, and counts what it stored', async () => {
    const vocab = createVocabulary();
    const stored = await vocab.importRows([
      { language: 'es', word: 'hola', level: 1 },
      { language: 'es', word: 'gato', level: 0 },
      { language: 'es', word: 'perro', level: 6 },
      { language: 'es', level: 1 },
      { language: 5, word: 'x', level: 1 },
      null,
      'text',
      { language: 'fr', word: 'chat', level: 2, extra: true },
    ]);
    expect(stored).toBe(2);

    const fresh = createVocabulary();
    await fresh.load('es');
    await fresh.load('fr');
    expect(fresh.saved('es')).toEqual([{ word: 'hola', level: 1 }]);
    expect(fresh.exportRows('fr')).toEqual([{ language: 'fr', word: 'chat', level: 2 }]);
  });

  it('updates a loaded language in memory and leaves others to the database', async () => {
    const vocab = createVocabulary();
    await vocab.load('es');
    await vocab.importRows([
      { language: 'es', word: 'hola', level: 2 },
      { language: 'fr', word: 'chat', level: 1 },
    ]);
    expect(vocab.level('es', 'hola')).toBe(2);
    expect(vocab.level('fr', 'chat')).toBe(0);
    await vocab.load('fr');
    expect(vocab.level('fr', 'chat')).toBe(1);
  });

  it('notifies once per language', async () => {
    const vocab = createVocabulary();
    const listener = vi.fn();
    vocab.subscribe(listener);
    await vocab.importRows([
      { language: 'es', word: 'a', level: 1 },
      { language: 'fr', word: 'b', level: 1 },
      { language: 'es', word: 'c', level: 2 },
    ]);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledWith({
      language: 'es',
      entries: [{ word: 'a', level: 1 }, { word: 'c', level: 2 }],
      imported: true,
    });
  });
});

describe('caches', () => {
  it('stores lemmas, including "no entry" as null', async () => {
    await putLemmas('es', new Map([['corriendo', 'correr'], ['xyz', null]]));
    expect(await getLemmas('es')).toEqual(new Map([['corriendo', 'correr'], ['xyz', null]]));
    expect((await getLemmas('fr')).size).toBe(0);
  });

  it('ignores lemma rows written without the rules tag', async () => {
    const old = await openDB('hilight-vocab', 3, {
      upgrade(db) {
        db.createObjectStore('words', { keyPath: ['language', 'word'] });
        db.createObjectStore('lemma-cache', { keyPath: ['language', 'word'] }).createIndex('by_language', 'language');
        db.createObjectStore('definition-cache', { keyPath: ['language', 'word'] });
      },
    });
    await old.put('lemma-cache', { language: 'es', word: 'viejo', lemma: null });
    old.close();
    expect((await getLemmas('es')).size).toBe(0);
  });

  it('returns a definition only for the source that cached it', async () => {
    const entry: DictionaryEntry = { word: 'hola', phonetic: '', definitions: [{ partOfSpeech: 'intj', text: 'hello' }] };
    await putDefinition('es', 'hola', 'wiktionary', entry);
    expect(await getDefinition('es', 'hola', 'wiktionary')).toEqual(entry);
    expect(await getDefinition('es', 'hola', 'custom:x')).toBeNull();
    expect(await getDefinition('es', 'adios', 'wiktionary')).toBeNull();
  });

  it('does not return a definition cached in the old shape', async () => {
    const old = await openDB('hilight-vocab', 3, {
      upgrade(db) {
        db.createObjectStore('words', { keyPath: ['language', 'word'] });
        db.createObjectStore('lemma-cache', { keyPath: ['language', 'word'] }).createIndex('by_language', 'language');
        db.createObjectStore('definition-cache', { keyPath: ['language', 'word'] });
      },
    });
    await old.put('definition-cache', {
      language: 'es',
      word: 'hola',
      source: 'wiktionary',
      definition: { word: 'hola', phonetic: '', definitions: [{ partOfSpeech: 'intj', definition: 'hello' }] },
    });
    old.close();
    expect(await getDefinition('es', 'hola', 'wiktionary')).toBeNull();
  });
});

describe('the shelf of books', () => {
  const entry = (id: string) => ({ id, name: `${id}.epub`, title: id, author: 'Someone', language: 'es', sectionIndex: 0, scrollFraction: 0 });
  const raw = async (key: string) => {
    await closeDatabases();
    const db = await openDB('hilight-library', 1);
    const row = await db.get('books', key);
    db.close();
    return row;
  };

  it('returns null before anything is saved', async () => {
    expect(await loadBook()).toBeNull();
    expect(await shelfBooks()).toEqual([]);
  });

  it('saves, updates the position, and on closing keeps the book on the shelf but does not reopen it', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['epub']) });
    await saveBookPosition({ sectionIndex: 3, scrollFraction: 0.5, progress: null });
    expect(await loadBook()).toMatchObject({ id: 'a', name: 'a.epub', sectionIndex: 3, scrollFraction: 0.5 });
    await clearBook();
    expect(await loadBook()).toBeNull();
    expect(await shelfBooks()).toMatchObject([{ id: 'a', sectionIndex: 3, scrollFraction: 0.5 }]);
  });

  it('keeps the place by its first word on screen, and drops an old word when the place is a section edge', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['epub']) });
    await saveBookPosition({ sectionIndex: 3, scrollFraction: 0.5, progress: null, textOffset: 1234 });
    expect(await loadBook()).toMatchObject({ sectionIndex: 3, scrollFraction: 0.5, textOffset: 1234 });
    await saveBookPosition({ sectionIndex: 4, scrollFraction: 0, progress: null });
    const again = await loadBook();
    expect(again).toMatchObject({ sectionIndex: 4, scrollFraction: 0 });
    expect(again).not.toHaveProperty('textOffset');
  });

  it('drops how far through the book it was when a new place is kept before the text is measured (R21: 51% then 44%)', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['epub']) });
    await saveBookPosition({ sectionIndex: 3, scrollFraction: 0.5, progress: 0.4, story: 0.45 });
    expect(await shelfBooks()).toMatchObject([{ sectionIndex: 3, progress: 0.4, story: 0.45 }]);
    await saveBookPosition({ sectionIndex: 5, scrollFraction: 0.1, progress: null });
    const [kept] = await shelfBooks();
    expect(kept).toMatchObject({ sectionIndex: 5, scrollFraction: 0.1 });
    expect(kept).not.toHaveProperty('story');
    expect(kept).not.toHaveProperty('progress');
  });

  it('keeps two different files with the same title as two books, and finds each again when it is reopened (story M5)', async () => {
    expect((await saveBook({ ...entry('Untitled'), file: new Blob(['first']) })).id).toBe('Untitled');
    expect((await saveBook({ ...entry('Untitled'), file: new Blob(['second']) })).id).toBe('Untitled\n2');
    expect((await saveBook({ ...entry('Untitled'), file: new Blob(['first']) })).id).toBe('Untitled');
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['Untitled', 'Untitled\n2']);
    expect(await (await shelfBookFile('Untitled'))!.text()).toBe('first');
    expect(await (await shelfBookFile('Untitled\n2'))!.text()).toBe('second');
  });

  it('keeps what was known of a book at its first opening, once, through later openings (story Q14)', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    const [first] = await shelfBooks();
    expect(first!.firstOpenedAt).toBe(first!.openedAt);
    expect(await saveBookStart('a', { known: 0.62, marked: 40 })).toBe(true);
    // Only once: the start is the first opening's.
    expect(await saveBookStart('a', { known: 0.9, marked: 99 })).toBe(false);
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    expect((await shelfBooks())[0]).toMatchObject({ firstOpenedAt: first!.firstOpenedAt, start: { known: 0.62, marked: 40 } });
  });

  it('keeps no start for a book whose first opening the shelf did not see', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    // As a book kept before the first opening was saved.
    const db = await openDB('hilight-library');
    const shelf = (await db.get('books', 'shelf')) as { firstOpenedAt?: number }[];
    delete shelf[0]!.firstOpenedAt;
    await db.put('books', shelf, 'shelf');
    db.close();
    expect(await saveBookStart('a', { known: 0.5, marked: 1 })).toBe(false);
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    expect((await shelfBooks())[0]!.firstOpenedAt).toBeUndefined();
  });

  it('puts the book closed first, also when another was opened after it in another tab (Ane, 25 Dec 2026)', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    await saveBook({ ...entry('b'), file: new Blob(['b']) });
    await clearBook('a', Date.now() + 1);
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['a', 'b']);
    expect(await loadBook()).toBeNull();
  });

  it('puts the book opened first after one kept while the clock was a year ahead', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    await clearBook('a', Date.now() + 365 * 24 * 60 * 60 * 1000);
    // A large book takes a while to read, so that it is kept some time after it was opened.
    let now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => (now += 5));
    await saveBook({ ...entry('b'), file: new Blob(['b']) });
    clock.mockRestore();
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['b', 'a']);
  });

  it('keeps a book closed while its file was still being read, without opening it again at the next start', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) }, () => false);
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['a']);
    expect(await loadBook()).toBeNull();
  });

  it('lists the books most recently opened first, each with its own place', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    await saveBookPosition({ sectionIndex: 2, scrollFraction: 0.25, progress: null });
    await saveBook({ ...entry('b'), file: new Blob(['b']) });
    await saveBookPosition({ sectionIndex: 5, scrollFraction: 0.75, progress: null });
    expect(await shelfBooks()).toMatchObject([
      { id: 'b', sectionIndex: 5, scrollFraction: 0.75 },
      { id: 'a', sectionIndex: 2, scrollFraction: 0.25 },
    ]);
    // Opening a book again moves it to the front.
    await saveBook({ ...entry('a'), sectionIndex: 2, scrollFraction: 0.25, file: new Blob(['a']) });
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['a', 'b']);
    expect(await (await shelfBookFile('b'))!.text()).toBe('b');
  });

  it(`keeps ${SHELF_MAX} books, and drops the bytes of the one opened longest ago`, async () => {
    for (let i = 0; i <= SHELF_MAX; i++) await saveBook({ ...entry(`book ${i}`), file: new Blob([`${i}`]) });
    const ids = (await shelfBooks()).map((b) => b.id);
    expect(ids).toHaveLength(SHELF_MAX);
    expect(ids).not.toContain('book 0');
    expect(await shelfBookFile('book 0')).toBeNull();
  });

  it('never drops a book for a pasted text, and keeps the last pasted texts beside the books', async () => {
    for (let i = 0; i < SHELF_MAX; i++) await saveBook({ ...entry(`book ${i}`), file: new Blob([`${i}`]) });
    for (let i = 0; i <= PASTED_MAX; i++) await saveBook({ ...entry(`text ${i}`), pasted: true, file: new Blob([`t${i}`]) });
    // Opened again from Home, a pasted text is still one.
    await saveBook({ ...entry('text 1'), file: new Blob(['t1']) });
    const kept = await shelfBooks();
    expect(kept.filter((b) => !b.pasted)).toHaveLength(SHELF_MAX);
    expect(kept.filter((b) => b.pasted).map((b) => b.id)).toEqual(['text 1', 'text 3', 'text 2']);
    expect(await shelfBookFile('text 0')).toBeNull();
    expect(await (await shelfBookFile('book 0'))!.text()).toBe('0');
  });

  it('removes a book with its bytes, and does not reopen it', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    await removeShelfBook('a');
    expect(await shelfBooks()).toEqual([]);
    expect(await shelfBookFile('a')).toBeNull();
    expect(await loadBook()).toBeNull();
  });

  it("keeps each shelf book's word counts for its language, and forgets them with the book", async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    await saveBook({ ...entry('b'), file: new Blob(['b']) });
    await saveBookWords('a', 'es', new Map([['que', 9], ['casa', 2]]));
    await saveBookWords('b', 'es', new Map([['perro', 4]]));
    const found = await bookWordsOf('es');
    expect([...found.keys()].sort()).toEqual(['a', 'b']);
    expect([...found.get('a')!]).toEqual([['que', 9], ['casa', 2]]);
    expect((await bookWordsOf('fr')).size).toBe(0);
    await removeShelfBook('a');
    expect([...(await bookWordsOf('es')).keys()]).toEqual(['b']);
    expect(await raw('words:a')).toBeUndefined();
  });

  it('keeps the counts of a book read only for the start page, apart from those of books opened', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['a']) });
    const counts = new Map([['que', 9]]);
    expect(await startPageWords('a', 'es', 'v1')).toBeNull();
    await saveStartPageWords('a', 'es', counts, 'v1');
    expect(await startPageWords('a', 'es', 'v1')).toEqual(counts);
    // Another language, or another version of the app, which may count differently: read again.
    expect(await startPageWords('a', 'nb', 'v1')).toBeNull();
    expect(await startPageWords('a', 'es', 'v2')).toBeNull();
    // Practice's order goes by the books the reader has opened.
    expect((await bookWordsOf('es')).size).toBe(0);
    // Once opened, its own counts hold for both, and stay.
    await saveBookWords('a', 'es', new Map([['que', 10]]));
    await saveStartPageWords('a', 'es', counts, 'v2');
    expect(await startPageWords('a', 'es', 'v2')).toEqual(new Map([['que', 10]]));
    expect((await bookWordsOf('es')).get('a')).toEqual(new Map([['que', 10]]));
  });

  it('keeps start page counts for a starter book, and none for a book taken off the shelf while it was read', async () => {
    await saveStartPageWords('starter:es.epub', 'es', new Map([['que', 1]]), 'v1');
    expect(await startPageWords('starter:es.epub', 'es', 'v1')).toEqual(new Map([['que', 1]]));
    await saveStartPageWords('gone', 'es', new Map([['que', 1]]), 'v1');
    expect(await raw('words:gone')).toBeUndefined();
  });

  it('keeps the bytes apart from the list, and does not rewrite them when the place changes', async () => {
    await saveBook({ ...entry('a'), file: new Blob(['epub bytes']) });
    expect((await raw('data:a')).byteLength).toBe(10);
    await saveBookPosition({ sectionIndex: 3, scrollFraction: 0.5, progress: null });
    expect((await raw('data:a')).byteLength).toBe(10);
    expect(await (await loadBook())!.file.text()).toBe('epub bytes');
  });

  it('returns a book kept by the version before the shelf, without an id, and drops that copy once it is on the shelf', async () => {
    const db = await openDB('hilight-library', 1, { upgrade: (d) => void d.createObjectStore('books') });
    await db.put('books', { name: 'old.epub', sectionIndex: 2, scrollFraction: 0.25 }, 'last');
    await db.put('books', new TextEncoder().encode('old epub').buffer, 'last-data');
    db.close();
    const book = await loadBook();
    expect(book).toMatchObject({ name: 'old.epub', sectionIndex: 2, scrollFraction: 0.25 });
    expect(book?.id).toBeUndefined();
    await saveBook({ ...entry('old'), file: book!.file });
    expect(await raw('last')).toBeUndefined();
    expect(await raw('last-data')).toBeUndefined();
  });

  // The test database does not give a stored Blob back as a Blob: this checks that the earlier form is still returned.
  it('still returns a book stored two versions ago (the file inside the record)', async () => {
    const db = await openDB('hilight-library', 1, { upgrade: (d) => void d.createObjectStore('books') });
    await db.put('books', { file: new Blob(['old epub']), name: 'old.epub', sectionIndex: 2, scrollFraction: 0.25 }, 'last');
    db.close();
    const book = await loadBook();
    expect(book).toMatchObject({ name: 'old.epub', sectionIndex: 2, scrollFraction: 0.25 });
    expect(book?.file).toBeTruthy();
  });

  it('ignores a position update when no book is saved', async () => {
    await saveBookPosition({ sectionIndex: 2, scrollFraction: 0.1, progress: null });
    expect(await loadBook()).toBeNull();
  });
});
