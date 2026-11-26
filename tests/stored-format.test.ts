/**
 * A browser that used an earlier published version holds that version's
 * data. This test puts such data in place, written without the app's own
 * storage code, and checks that today's code reads all of it: saved words
 * and their levels, the open book and the place in it, the settings, the
 * reader's levels, corrections and lookup history. A change to the stored
 * format that would lose a reader's data fails here before it is published.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/stored-format-1.json';

interface StoreFixture {
  name: string;
  keyPath: string | string[] | null;
  indexes: { name: string; keyPath: string | string[] }[];
  rows: unknown[];
}

function seedDatabase(name: string, version: number, stores: StoreFixture[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      for (const store of stores) {
        const created = request.result.createObjectStore(store.name, store.keyPath === null ? undefined : { keyPath: store.keyPath });
        for (const index of store.indexes) created.createIndex(index.name, index.keyPath);
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(stores.map((s) => s.name), 'readwrite');
      for (const store of stores) {
        for (const row of store.rows) {
          if (store.keyPath === null) {
            const { key, value } = row as { key: string; value: Record<string, unknown> };
            // The book's file is binary and not part of the fixture.
            tx.objectStore(store.name).put({ ...value, file: new Blob(['epub']) }, key);
          } else tx.objectStore(store.name).put(row);
        }
      }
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
  // The app's modules read storage when they are first imported.
  vi.resetModules();
});

describe('data stored by the version published on 2026-11-26', () => {
  it('keeps every saved word at its level, in each language', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await vocabulary.load('es');
    await vocabulary.load('ja');
    expect(vocabulary.level('es', 'carta')).toBe(1);
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(vocabulary.level('es', 'puente')).toBe(3);
    expect(vocabulary.level('ja', '時計')).toBe(1);
    expect(vocabulary.saved('es')).toHaveLength(3);
  });

  it('keeps the cached dictionary forms', async () => {
    const { getLemmas } = await import('../src/vocab/db');
    expect((await getLemmas('es')).get('casas')).toBe('casa');
  });

  it('keeps the open book and the place in it', async () => {
    const { loadBook } = await import('../src/vocab/db');
    const { rememberedPosition } = await import('../src/app/state');
    const book = await loadBook();
    expect(book).toMatchObject({ name: 'reloj.epub', sectionIndex: 4, scrollFraction: 0.3 });
    expect(book?.file).toBeTruthy();
    expect(rememberedPosition('El reloj de la montaña\nAna Ruiz')).toEqual({ sectionIndex: 4, scrollFraction: 0.37 });
  });

  it('keeps the settings', async () => {
    const state = await import('../src/app/state');
    expect(state.language.value).toBe('es');
    expect(state.fontSize.value).toBe(20);
    expect(state.theme.value).toBe('sepia');
    expect(state.lineSpacing.value).toBe('loose');
    expect(state.justify.value).toBe('off');
    expect(state.markUnknown.value).toBe(true);
    expect(state.showLastSeen.value).toBe(true);
    expect(state.verticalText.value).toBe('book');
    expect(state.toolbarBottom.value).toBe(true);
  });

  it("keeps the reader's levels, with their names, colours and styles", async () => {
    const { levels } = await import('../src/app/state');
    expect(levels.value).toEqual(JSON.parse(fixture.localStorage['hilight-levels']));
  });

  it('keeps word corrections and the lookup history', async () => {
    const { correctionsOf } = await import('../src/app/corrections');
    const { lastEncounter } = await import('../src/app/encounters');
    expect(correctionsOf('es')).toEqual({
      joins: ['sin embargo'],
      splits: [{ text: 'dámelo', parts: ['dá', 'me', 'lo'] }],
      forms: [{ printed: 'fui', form: 'ir' }],
      names: ['Marta'],
    });
    expect(lastEncounter('es', 'carta')).toMatchObject({ book: 'El reloj de la montaña', at: 1795700000000 });
  });
});
