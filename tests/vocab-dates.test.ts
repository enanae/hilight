import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { createVocabulary } from '../src/vocab/vocabulary';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

describe('when a level was last set (story VT3)', () => {
  it('is kept with each change and stored with the row', async () => {
    vi.setSystemTime(new Date(2026, 11, 5, 10));
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'hola', level: 1 }]);
    const first = vocab.changedAt('es', 'hola');
    expect(first).toBe(new Date(2026, 11, 5, 10).getTime());
    vi.setSystemTime(new Date(2026, 11, 6, 9));
    await vocab.set('es', [{ word: 'hola', level: 2 }]);
    expect(vocab.changedAt('es', 'hola')).toBe(new Date(2026, 11, 6, 9).getTime());
    expect((await getWords('es'))[0]?.changed).toBe(new Date(2026, 11, 6, 9).getTime());
  });

  it('is read back after a reload, and unknown for rows saved before dates were kept', async () => {
    await putWords([
      { language: 'es', word: 'viejo', level: 1 },
      { language: 'es', word: 'nuevo', level: 2, changed: 1_700_000_000_000 },
    ]);
    const vocab = createVocabulary();
    await vocab.load('es');
    expect(vocab.changedAt('es', 'viejo')).toBeUndefined();
    expect(vocab.changedAt('es', 'nuevo')).toBe(1_700_000_000_000);
  });

  it('goes with a word set back to unknown, and is unchanged by a set that changes nothing', async () => {
    vi.setSystemTime(new Date(2026, 11, 5));
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'hola', level: 1 }]);
    vi.setSystemTime(new Date(2026, 11, 6));
    await vocab.set('es', [{ word: 'hola', level: 1 }]);
    expect(vocab.changedAt('es', 'hola')).toBe(new Date(2026, 11, 5).getTime());
    await vocab.set('es', [{ word: 'hola', level: 0 }]);
    expect(vocab.changedAt('es', 'hola')).toBeUndefined();
  });

  it('travels in export and import', async () => {
    const vocab = createVocabulary();
    await vocab.importRows([
      { language: 'es', word: 'casa', level: 1, changed: 1_700_000_000_000 },
      { language: 'es', word: 'perro', level: 2 },
      { language: 'es', word: 'gato', level: 2, changed: 'yesterday' },
    ]);
    await vocab.load('es');
    expect(vocab.changedAt('es', 'casa')).toBe(1_700_000_000_000);
    expect(vocab.changedAt('es', 'perro')).toBeUndefined();
    expect(vocab.changedAt('es', 'gato')).toBeUndefined();
    expect(vocab.exportRows('es')).toContainEqual({ language: 'es', word: 'casa', level: 1, changed: 1_700_000_000_000 });
    expect(vocab.exportRows('es')).toContainEqual({ language: 'es', word: 'perro', level: 2 });
  });
});
