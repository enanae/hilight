/**
 * The data a browser holds after sprint F1 (levels stored on dictionary
 * forms), written without the app's own storage code: today's code must read
 * all of it. Beside stored-format.test.ts, which keeps the older sample.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/stored-format-2.json';

interface StoreFixture {
  name: string;
  keyPath: string | string[];
  indexes: { name: string; keyPath: string | string[] }[];
  rows: unknown[];
}

function seedDatabase(name: string, version: number, stores: StoreFixture[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      for (const store of stores) {
        const created = request.result.createObjectStore(store.name, { keyPath: store.keyPath });
        for (const index of store.indexes) created.createIndex(index.name, index.keyPath);
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(stores.map((s) => s.name), 'readwrite');
      for (const store of stores) for (const row of store.rows) tx.objectStore(store.name).put(row);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  localStorage.clear();
  for (const [key, value] of Object.entries(fixture.localStorage)) localStorage.setItem(key, value);
  for (const db of fixture.databases) await seedDatabase(db.name, db.version, db.stores as StoreFixture[]);
  vi.resetModules();
});

describe('data stored after levels moved to dictionary forms (2026-11-30)', () => {
  it('shows each word\'s level on every printed form the lemma cache names', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await vocabulary.load('es');
    await vocabulary.load('nb');
    expect(vocabulary.level('es', 'mostrar')).toBe(1);
    expect(vocabulary.level('es', 'mostraba')).toBe(1);
    expect(vocabulary.level('es', 'mostraban')).toBe(1);
    expect(vocabulary.level('es', 'podo')).toBe(3);
    expect(vocabulary.level('es', 'puedo')).toBe(3);
    expect(vocabulary.level('es', 'cartas')).toBe(1);
    expect(vocabulary.levelWord('es', 'podo')).toBe('poder');
    expect(vocabulary.level('nb', 'dragene')).toBe(1);
    // A form no cache row names keeps its own (unsaved) level.
    expect(vocabulary.level('es', 'pude')).toBe(0);
  });

  it('counts a word once, whatever its forms', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await vocabulary.load('es');
    expect(vocabulary.saved('es')).toHaveLength(4);
    const { makeBackup } = await import('../src/app/backup');
    const backup = await makeBackup();
    expect(backup.words.filter((row) => row.language === 'es').map((row) => row.word).sort()).toEqual(['carta', 'mostrar', 'poder', 'ser']);
  });

  it('keeps a form chosen in the popup as a correction, and practice records on dictionary forms', async () => {
    const { correctionsOf } = await import('../src/app/corrections');
    const { records } = await import('../src/practice/store');
    expect(correctionsOf('es').forms).toEqual([{ printed: 'era', form: 'ser' }]);
    expect(records('es')).toEqual({ mostrar: { box: 2, due: 1795700000000 } });
  });

  it('leaves the stored rows as they were: nothing to move', async () => {
    const { getWords } = await import('../src/vocab/db');
    expect((await getWords('es')).map((row) => row.word).sort()).toEqual(['carta', 'mostrar', 'poder', 'ser']);
  });
});
