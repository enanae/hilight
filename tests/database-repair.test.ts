// A database that exists without its stores (something opened it first, empty) is repaired on opening (story M7).
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closePhraseDatabase, getPhrases, putPhrases } from '../src/phrases/db';
import { closeDatabases, saveBook, shelfBooks } from '../src/vocab/db';

const phrase = {
  language: 'es', id: 'de nada', text: 'de nada', words: ['de', 'nada'], translation: null, sentence: null, book: null, level: 1 as const, saved: '2026-12-04T10:00:00.000Z',
};

/** Make the database at version 1 with no stores, as an open without a version does. */
async function makeEmpty(name: string): Promise<void> {
  (await openDB(name, 1)).close();
}

beforeEach(async () => {
  await closePhraseDatabase();
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

describe('a database missing its stores', () => {
  it('gets them on opening, and keeps what is saved in them after that', async () => {
    await makeEmpty('hilight-phrases');
    await putPhrases([phrase]);
    expect(await getPhrases('es')).toMatchObject([{ id: 'de nada' }]);
    // Opened again later at the version the app asks for, which is now below the repaired one.
    await closePhraseDatabase();
    expect(await getPhrases('es')).toMatchObject([{ id: 'de nada' }]);
  });

  it('is repaired for the shelf too', async () => {
    await makeEmpty('hilight-library');
    await saveBook({ id: 'a', name: 'a.epub', title: 'a', author: '', language: 'es', sectionIndex: 0, scrollFraction: 0, file: new Blob(['a']) });
    expect((await shelfBooks()).map((b) => b.id)).toEqual(['a']);
  });
});
