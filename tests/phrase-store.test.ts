// Saved phrases: stored in their own database, and kept across a reload.
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closePhraseDatabase } from '../src/phrases/db';
import { cleanPhrase, createPhraseStore, phraseId, type SavedPhrase } from '../src/phrases/store';

function row(words: string[], level: 1 | 2 = 1, extra: Partial<SavedPhrase> = {}): SavedPhrase {
  return {
    language: 'es',
    id: phraseId(words),
    text: words.join(' '),
    words,
    translation: 'showed no signs',
    sentence: 'El hombre no mostraba señales.',
    book: 'Libro',
    level,
    saved: '2026-11-29T10:00:00.000Z',
    ...extra,
  };
}

beforeEach(async () => {
  await closePhraseDatabase();
  indexedDB = new IDBFactory();
});

describe('saved phrases', () => {
  it('survive a reload: saved, changed and removed', async () => {
    const first = createPhraseStore();
    expect(await first.put(row(['no', 'mostraba', 'señales']))).toBeNull();
    await first.put(row(['casa', 'blanca']));
    // A new store reads what the database holds, as after a reload.
    const second = createPhraseStore();
    await second.load('es');
    expect(second.list('es').map((p) => p.id).sort()).toEqual(['casa blanca', 'no mostraba señales']);

    const replaced = await second.put(row(['casa', 'blanca'], 2));
    expect(replaced?.level).toBe(1);
    expect((await second.remove('es', 'no mostraba señales'))?.translation).toBe('showed no signs');
    expect(await second.remove('es', 'no mostraba señales')).toBeNull();

    const third = createPhraseStore();
    await third.load('es');
    expect(third.list('es').map((p) => [p.id, p.level])).toEqual([['casa blanca', 2]]);
  });

  it('are kept per language and announced to subscribers', async () => {
    const store = createPhraseStore();
    const heard: string[] = [];
    store.subscribe((c) => heard.push(`${c.language}:${c.ids.join()}`));
    await store.put(row(['casa', 'blanca']));
    await store.put(row(['das', 'haus'], 1, { language: 'de' }));
    await store.load('de');
    expect(store.list('es')).toHaveLength(1);
    expect(store.list('de')).toHaveLength(1);
    expect(heard).toEqual(['es:casa blanca', 'de:das haus']);
  });

  it('announce a change at once, before it is stored', async () => {
    const store = createPhraseStore();
    await store.load('es');
    const order: string[] = [];
    store.subscribe(() => order.push('announced'));
    const stored = store.put(row(['casa', 'blanca'])).then(() => order.push('stored'));
    // A few turns of waiting promises: far sooner than a database answers.
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(order).toEqual(['announced']);
    await stored;
    expect(order).toEqual(['announced', 'stored']);
  });

  it('use their own database and leave the other two alone', async () => {
    const store = createPhraseStore();
    await store.put(row(['casa', 'blanca']));
    const names = (await indexedDB.databases()).map((d) => d.name);
    expect(names).toEqual(['hilight-phrases']);
    const db = await openDB('hilight-phrases');
    expect(db.version).toBe(1);
    expect([...db.objectStoreNames]).toEqual(['phrases']);
    db.close();
  });

  it('import skips malformed rows and keeps a phrase saved here as it is', async () => {
    const store = createPhraseStore();
    await store.put(row(['casa', 'blanca'], 1));
    const stored = await store.importRows([
      row(['casa', 'blanca'], 2),
      { language: 'es', words: ['solo'], text: 'solo', level: 1 },
      { language: 'es', words: ['a', 'b'], text: 'a b', level: 9 },
      // A phrase can be saved as Unknown (story R12).
      { language: 'es', words: ['c', 'd'], text: 'c d', level: 0 },
      'nonsense',
    ]);
    // Counted: the phrases new here (c d), not casa blanca, which was saved already and keeps its own level.
    expect(stored).toBe(1);
    expect(store.get('es', 'c d')?.level).toBe(0);
    expect(store.get('es', 'casa blanca')?.level).toBe(1);
    await expect(store.importRows({})).rejects.toThrow();
  });

  it('cleanPhrase fills the optional fields', () => {
    expect(cleanPhrase({ language: 'es', text: 'a b', words: ['a', 'b'], level: 1 })).toMatchObject({ id: 'a b', translation: null, sentence: null, book: null });
  });
});
