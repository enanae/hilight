import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPracticeRows, writePracticeRows } from '../src/practice/db';
import {
  loadPractice,
  mergeRecords,
  moveRecords,
  PHRASE_PRACTICE_KEY,
  PRACTICE_KEY,
  practiceLoaded,
  practiceStored,
  practiceVersion,
  prune,
  records,
  restoreRecord,
  saveRecord,
  storedRecords,
} from '../src/practice/store';
import { DAY_MS } from '../src/practice/schedule';

/** The rows of the database, as `language word: box`. */
const rowsKept = async (store: 'words' | 'phrases' = 'words') => (await getPracticeRows())[store].map(({ language, word, record }) => `${language} ${word}: ${record.box}`);

/** The practice records as the app finds them at its next start. */
async function startAgain() {
  vi.resetModules();
  const store = await import('../src/practice/store');
  await store.practiceStored();
  return store;
}

beforeEach(() => localStorage.clear());
afterEach(async () => {
  vi.restoreAllMocks();
  await practiceStored();
  localStorage.clear();
  // Also the rows of a store that a test started again: this one does not know them.
  const rows = await getPracticeRows();
  await writePracticeRows((['words', 'phrases'] as const).flatMap((store) => rows[store].map((row) => ({ ...row, store, record: undefined }))));
});

describe('practice records', () => {
  it('are kept per language, words apart from phrases, each in a row of its own', async () => {
    saveRecord('es', 'casa', { box: 1, due: 100 });
    saveRecord('es', 'perro', { box: 0, due: 50, missed: true });
    saveRecord('fr', 'maison', { box: 2, due: 300 });
    saveRecord('es', 'de nuevo', { box: 3, due: 9 }, PHRASE_PRACTICE_KEY);
    expect(records('es')).toEqual({ casa: { box: 1, due: 100 }, perro: { box: 0, due: 50, missed: true } });
    expect(records('es', PHRASE_PRACTICE_KEY)).toEqual({ 'de nuevo': { box: 3, due: 9 } });
    await practiceStored();
    expect(await rowsKept()).toEqual(['es casa: 1', 'es perro: 0', 'fr maison: 2']);
    expect(await rowsKept('phrases')).toEqual(['es de nuevo: 3']);
    expect(localStorage.getItem(PRACTICE_KEY)).toBeNull();
  });

  it('are all gone once everything is deleted, also that of an answer taken back just before', async () => {
    saveRecord('es', 'casa', { box: 1, due: 100 });
    await practiceStored();
    restoreRecord('es', 'casa', undefined);
    localStorage.clear();
    await loadPractice();
    expect(records('es')).toEqual({});
    expect(await rowsKept()).toEqual([]);
  });

  it('hold a step under the code it always had, read back as this version numbers it', async () => {
    saveRecord('es', 'casa', { box: 1, due: 100, step: 3 });
    await practiceStored();
    expect((await getPracticeRows()).words[0]!.record.step).toBe(2);
    expect(storedRecords(PRACTICE_KEY)).toEqual({ es: { casa: { box: 1, due: 100, step: 2 } } });
    expect(records('es').casa!.step).toBe(3);
  });

  it('write only the word answered, however many there are', async () => {
    await mergeRecords({ es: Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`w${i}`, { box: 1, due: i }])) }, PRACTICE_KEY);
    await practiceStored();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    saveRecord('es', 'w7', { box: 2, due: 1 });
    await practiceStored();
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('are put back as they were before an answer, and dropped when there were none', async () => {
    saveRecord('es', 'casa', { box: 2, due: 400 });
    restoreRecord('es', 'casa', { box: 1, due: 100 });
    saveRecord('es', 'perro', { box: 1, due: 1 });
    restoreRecord('es', 'perro', undefined);
    await practiceStored();
    expect(records('es')).toEqual({ casa: { box: 1, due: 100 } });
    expect(await rowsKept()).toEqual(['es casa: 1']);
  });

  it('go when their words are no longer saved', async () => {
    saveRecord('es', 'casa', { box: 1, due: 100 });
    saveRecord('es', 'perro', { box: 1, due: 100 });
    saveRecord('fr', 'maison', { box: 1, due: 100 });
    prune('es', new Set(['casa']));
    await practiceStored();
    expect(records('es')).toEqual({ casa: { box: 1, due: 100 } });
    expect(await rowsKept()).toEqual(['es casa: 1', 'fr maison: 1']);
  });
});

describe('practice records kept in localStorage before', () => {
  it('are answered from at once, and copied to the database', async () => {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { casa: { box: 1, due: 100, step: 2 } } }));
    localStorage.setItem(PHRASE_PRACTICE_KEY, JSON.stringify({ es: { 'de nuevo': { box: 3, due: 9 } } }));
    expect(practiceLoaded.value).toBe(false);
    expect(records('es')).toEqual({ casa: { box: 1, due: 100, step: 3 } });
    await practiceStored();
    expect(await rowsKept()).toEqual(['es casa: 1']);
    expect(await rowsKept('phrases')).toEqual(['es de nuevo: 3']);
    expect(records('es')).toEqual({ casa: { box: 1, due: 100, step: 3 } });
  });

  it('are left there for a reader who is given the older version again, whose answers are then joined in', async () => {
    const before = JSON.stringify({ es: { casa: { box: 4, due: 20 * DAY_MS }, perro: { box: 1, due: 2 * DAY_MS }, gato: { box: 1, due: 2 * DAY_MS } } });
    localStorage.setItem(PRACTICE_KEY, before);
    await practiceStored();
    // Answered here on day 6.
    saveRecord('es', 'perro', { box: 2, due: 9 * DAY_MS });
    saveRecord('es', 'gato', { box: 2, due: 9 * DAY_MS });
    await practiceStored();
    expect(localStorage.getItem(PRACTICE_KEY)).toBe(before);

    // The older version goes on from its own copy, and writes that as a whole: gato is missed there on day 8.
    const older = { casa: { box: 5, due: 60 * DAY_MS }, perro: { box: 1, due: 2 * DAY_MS }, gato: { box: 0, due: 8 * DAY_MS, missed: true } };
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: older }));
    const next = await startAgain();
    expect(next.records('es')).toEqual({ casa: { box: 5, due: 60 * DAY_MS }, perro: { box: 2, due: 9 * DAY_MS }, gato: older.gato });
  });

  it('are read only once: what was answered or dropped since is not put back at the next start', async () => {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { casa: { box: 1, due: 100 }, perro: { box: 1, due: 100 } } }));
    await practiceStored();
    prune('es', new Set(['casa']));
    await practiceStored();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    const next = await startAgain();
    expect(next.records('es')).toEqual({ casa: { box: 1, due: 100 } });
    expect(put).not.toHaveBeenCalled();
  });

  it('do not replace newer ones when the database can only be read later', async () => {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { casa: { box: 1, due: 100 } } }));
    await practiceStored();
    saveRecord('es', 'casa', { box: 3, due: 20 * DAY_MS });
    await practiceStored();
    const refused = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('gone', 'InvalidStateError');
    });
    const next = await startAgain();
    refused.mockRestore();
    next.saveRecord('es', 'perro', { box: 1, due: 1 });
    await next.practiceStored();
    expect(next.records('es')).toEqual({ casa: { box: 3, due: 20 * DAY_MS }, perro: { box: 1, due: 1 } });
  });

  it('are copied again when the browser has lost the database', async () => {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { casa: { box: 1, due: 100 } } }));
    await practiceStored();
    await writePracticeRows([{ store: 'words', language: 'es', word: 'casa', record: undefined }]);
    const next = await startAgain();
    expect(next.records('es')).toEqual({ casa: { box: 1, due: 100 } });
  });

  it('stay there when the database refuses them', async () => {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { casa: { box: 1, due: 100 } } }));
    const refused = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('no room', 'QuotaExceededError');
    });
    await loadPractice();
    await practiceStored();
    expect(records('es')).toEqual({ casa: { box: 1, due: 100 } });
    expect(localStorage.getItem(PRACTICE_KEY)).not.toBeNull();
    refused.mockRestore();
  });

  it('put there again by an older version are joined to the rows: per word the later review stays', async () => {
    await writePracticeRows([
      { store: 'words', language: 'es', word: 'casa', record: { box: 3, due: 20 * DAY_MS } }, // answered on day 13
      { store: 'words', language: 'es', word: 'perro', record: { box: 1, due: 2 * DAY_MS } }, // day 1
      { store: 'words', language: 'es', word: 'gato', record: { box: 4, due: 9 } },
    ]);
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { casa: { box: 1, due: 6 * DAY_MS }, perro: { box: 1, due: 9 * DAY_MS } } }));
    await practiceStored();
    expect(records('es')).toEqual({ casa: { box: 3, due: 20 * DAY_MS }, perro: { box: 1, due: 9 * DAY_MS }, gato: { box: 4, due: 9 } });
  });

  it('that are not JSON, not an object, or not a record are passed over', async () => {
    for (const [text, expected] of [
      ['{not json', {}],
      ['[1,2]', {}],
      [JSON.stringify({ es: { casa: { box: 9, due: 1 }, perro: { box: 1, due: 2 } }, fr: 'x' }), { perro: { box: 1, due: 2 } }],
    ] as const) {
      localStorage.clear();
      localStorage.setItem(PRACTICE_KEY, text);
      expect(records('es')).toEqual(expected);
    }
    expect(records('fr')).toEqual({});
  });
});

describe('practice records before and without the database', () => {
  it('an answer given before the read stays on top of what was stored', async () => {
    await writePracticeRows([
      { store: 'words', language: 'es', word: 'casa', record: { box: 1, due: 1 } },
      { store: 'words', language: 'es', word: 'perro', record: { box: 1, due: 1 } },
    ]);
    saveRecord('es', 'casa', { box: 2, due: 500 });
    const before = practiceVersion.value;
    await practiceStored();
    expect(records('es')).toEqual({ casa: { box: 2, due: 500 }, perro: { box: 1, due: 1 } });
    expect(practiceVersion.value).toBeGreaterThan(before);
    expect((await rowsKept()).sort()).toEqual(['es casa: 2', 'es perro: 1']);
  });

  it('a database that could not be read at first gives its records once it can, before anything is written', async () => {
    await writePracticeRows([{ store: 'words', language: 'es', word: 'perro', record: { box: 4, due: 1 } }]);
    const refused = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('gone', 'InvalidStateError');
    });
    await loadPractice();
    expect(practiceLoaded.value).toBe(true);
    saveRecord('es', 'casa', { box: 1, due: 5 });
    await practiceStored();
    expect(records('es')).toEqual({ casa: { box: 1, due: 5 } });
    refused.mockRestore();
    await practiceStored();
    expect(records('es')).toEqual({ casa: { box: 1, due: 5 }, perro: { box: 4, due: 1 } });
    expect((await rowsKept()).sort()).toEqual(['es casa: 1', 'es perro: 4']);
  });

  it('moved levels wait for the read, so that no record is missed', async () => {
    await writePracticeRows([{ store: 'words', language: 'es', word: 'casas', record: { box: 4, due: 1 } }]);
    await moveRecords('es', [{ from: 'casas', to: 'casa' }]);
    expect(records('es')).toEqual({ casa: { box: 4, due: 1 } });
  });
});

describe('practice records in two tabs', () => {
  it('an answer in one is known in the other', async () => {
    await loadPractice();
    const otherTab = new BroadcastChannel('hilight-practice');
    otherTab.postMessage([{ store: 'words', language: 'es', word: 'casa', record: { box: 2, due: 7, step: 2 } }]);
    await vi.waitFor(() => expect(records('es')).toEqual({ casa: { box: 2, due: 7, step: 3 } }));
    otherTab.close();
  });
});

describe('merging a backup', () => {
  it('leaves everything a record here holds when another word is taken from the file', async () => {
    saveRecord('es', 'casa', { box: 1, due: 100, passes: 2, forms: { casas: 'r' }, lastForm: 'casas' });
    expect(await mergeRecords({ es: { perro: { box: 1, due: 5 } } }, PRACTICE_KEY)).toBe(1);
    expect(records('es').casa).toEqual({ box: 1, due: 100, passes: 2, forms: { casas: 'r' }, lastForm: 'casas' });
  });
});
