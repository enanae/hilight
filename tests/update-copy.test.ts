/**
 * A copy of the reader's data from just before each update (app/update-copy.ts, docs/keeping-words-safe.md threat 4):
 * kept the first time a new version starts on a device with data, three at most, and restorable as a backup.
 */
import { thisVersion } from '../src/app/this-version';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Today's update copy module, loaded first, as main.tsx loads it before the modules that read stored values. */
async function freshCopy() {
  vi.resetModules();
  return import('../src/app/update-copy');
}

/** The app's modules, loaded fresh. */
async function fresh() {
  vi.resetModules();
  return {
    backup: await import('../src/app/backup'),
    vocabulary: (await import('../src/vocab/vocabulary')).vocabulary,
    state: await import('../src/app/state'),
  };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('a copy before each update', () => {
  it('is not kept for a new reader, who has nothing to lose', async () => {
    const copy = await freshCopy();
    expect(copy.keepCopyIfUpdated()).toBeNull();
    expect(localStorage.getItem(copy.VERSION_SEEN_KEY)).toBe(thisVersion());
    expect(await copy.listUpdateCopies()).toEqual([]);
  });

  it('is kept when a new version first starts, once, and restores the words, place and settings', async () => {
    const before = await fresh();
    await before.vocabulary.set('es', [
      { word: 'casa', level: 1 },
      { word: 'perro', level: 3 },
    ]);
    localStorage.setItem('hilight-theme', 'sepia');
    localStorage.setItem('hilight-book-positions', JSON.stringify([{ book: 'Libro\nAutora', sectionIndex: 2, scrollFraction: 0.5 }]));
    localStorage.setItem('hilight-version-seen', 'index-OLD.js');

    const copy = await freshCopy();
    await copy.keepCopyIfUpdated(1_000);
    expect(copy.keepCopyIfUpdated(2_000)).toBeNull();
    const [kept] = await copy.listUpdateCopies();
    expect(kept).toMatchObject({ saved: 1_000, from: 'index-OLD.js', to: thisVersion() });
    expect(kept!.backup.words).toHaveLength(2);
    expect(kept!.backup.storage['hilight-theme']).toBe('sepia');

    // A bad update changed the words; the copy brings them back.
    const after = await fresh();
    await after.vocabulary.set('es', [{ word: 'casa', level: 4 }]);
    await after.backup.restoreBackup(JSON.parse(JSON.stringify(kept!.backup)), { kind: 'replace', language: 'es' });
    await after.vocabulary.load('es');
    expect(Object.fromEntries(after.vocabulary.saved('es').map((w) => [w.word, w.level]))).toEqual({ casa: 1, perro: 3 });
  });

  it('keeps the newest three', async () => {
    await (await fresh()).vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    const copy = await freshCopy();
    localStorage.setItem('hilight-theme', 'dark');
    for (let i = 1; i <= 5; i++) {
      localStorage.setItem('hilight-version-seen', `index-${i}.js`);
      await copy.keepCopyIfUpdated(i * 1_000);
    }
    expect((await copy.listUpdateCopies()).map((c) => c.from)).toEqual(['index-5.js', 'index-4.js', 'index-3.js']);
  });

  it('is not kept when there are no words yet, and makes no database that was not there', async () => {
    const copy = await freshCopy();
    localStorage.setItem('hilight-theme', 'dark');
    await copy.keepCopyIfUpdated();
    expect(localStorage.getItem(copy.VERSION_SEEN_KEY)).toBe(thisVersion());
    expect((await indexedDB.databases()).map((d) => d.name)).toEqual([]);
  });
});
