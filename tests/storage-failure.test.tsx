// What the reader gets when the browser refuses storage: each module is
// imported afresh, so that its start-up reads meet the refusing storage.
import { cleanup, render, screen } from '@testing-library/preact';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const UNAVAILABLE = "HiLight can't save on this device right now, so changes you make now may be lost when you close it. To keep your words, back them up in Settings, on the Data tab.";
const NOT_SAVED = 'Your words are not saved.';
const SETTINGS_NOT_SAVED = 'Your settings are not saved.';
const BLOCKED = 'HiLight is open in another tab, so this tab cannot load your saved words. Close the other HiLight tabs, then reload this page.';

const ownLocalStorage = Object.getOwnPropertyDescriptor(window, 'localStorage');

/** As Safari with "Block all cookies": reading window.localStorage throws. */
function refuseLocalStorage(): void {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    },
  });
}

/** A localStorage that reads but refuses every write for want of space. */
function fillLocalStorage(): void {
  const real = window.localStorage;
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => real.getItem(key),
      setItem: () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      },
      removeItem: (key: string) => real.removeItem(key),
    },
  });
}

/** As a private window that refuses IndexedDB: open throws. */
function refuseIndexedDB(): void {
  vi.stubGlobal('indexedDB', {
    open() {
      throw new DOMException('A mutation operation was attempted on a database that did not allow mutations.', 'InvalidStateError');
    },
  });
}

async function freshModules() {
  vi.resetModules();
  const state = await import('../src/app/state');
  const { vocabulary } = await import('../src/vocab/vocabulary');
  return { state, vocabulary };
}

/** The messages of the toasts shown now, the action toast and the message about changes not saved included. */
function shown(state: typeof import('../src/app/state')): string[] {
  const messages = state.toasts.value.map((t) => t.message);
  if (state.actionToast.value) messages.push(state.actionToast.value.message);
  if (state.unsavedWarning.value) messages.push(state.unsavedWarning.value.message);
  return messages;
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('indexedDB', new IDBFactory());
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  // Preact runs the effects' clean-ups of the unmounted app after a frame (a timer under jsdom): let them run while
  // the document is still there, or one fires after the file's environment is gone and fails the whole run.
  await new Promise((resolve) => setTimeout(resolve, 100));
  vi.doUnmock('../src/vocab/db');
  vi.unstubAllGlobals();
  if (ownLocalStorage) Object.defineProperty(window, 'localStorage', ownLocalStorage);
  else delete (window as { localStorage?: Storage }).localStorage;
  const { closeDatabases } = await import('../src/vocab/db');
  await closeDatabases();
});

describe('localStorage refused', () => {
  it('starts with defaults, keeps settings in memory and says so once', async () => {
    refuseLocalStorage();
    const { state } = await freshModules();
    expect(state.language.value).toBe('en');
    expect(state.fontSize.value).toBe(state.FONT_SIZE.default);

    state.fontSize.value = 20;
    state.language.value = 'es';
    state.rememberBookLanguage('Libro\nAutora', 'es');
    state.rememberPosition('Libro\nAutora', { sectionIndex: 2, scrollFraction: 0.5 });
    // Kept for the session.
    expect(state.rememberedLanguage('Libro\nAutora')).toBe('es');
    expect(state.rememberedPosition('Libro\nAutora')).toEqual({ sectionIndex: 2, scrollFraction: 0.5 });
    expect(shown(state)).toEqual([UNAVAILABLE]);
  });

  it('keeps each word correction for the session, not only the last', async () => {
    refuseLocalStorage();
    vi.resetModules();
    const corrections = await import('../src/app/corrections');
    corrections.joinWords('es', 'casa blanca', { quiet: true });
    corrections.splitWord('es', 'paraguas', ['para', 'guas']);
    expect(corrections.correctionList('es').map(corrections.describeCorrection)).toEqual([
      'casa blanca is treated as one word',
      'paraguas is split into para + guas',
    ]);
  });

  it('reads and writes the dictionary setting without throwing', async () => {
    refuseLocalStorage();
    vi.resetModules();
    const settings = await import('../src/dictionary/settings');
    settings.setDictionarySetting('fr', { customUrl: 'https://example.org/{word}' });
    expect(settings.getDictionarySetting('fr')).toEqual({ customUrl: 'https://example.org/{word}' });
  });
});

describe('localStorage full', () => {
  it('keeps the new value for the session and says once that storage is full', async () => {
    fillLocalStorage();
    const { state } = await freshModules();
    state.fontSize.value = 18;
    state.fontSize.value = 19;
    state.rememberBookLanguage('Libro\nAutora', 'es');
    expect(state.rememberedLanguage('Libro\nAutora')).toBe('es');
    // Said as a change not saved, with what to do (R22 mats-1), not as a passing notice.
    expect(shown(state)).toEqual([SETTINGS_NOT_SAVED]);
  });
});

describe('a value this tab could not write', () => {
  it('gives way to the value another tab stores later', async () => {
    const real = window.localStorage;
    let full = true;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => real.getItem(key),
        setItem: (key: string, value: string) => {
          if (full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
          real.setItem(key, value);
        },
        removeItem: (key: string) => real.removeItem(key),
      },
    });
    vi.resetModules();
    const { readStored, writeStored } = await import('../src/storage');
    expect(writeStored('hilight-corrections', '{"mine":1}')).toBe(false);
    expect(readStored('hilight-corrections')).toBe('{"mine":1}');

    // Space was freed and another tab stored its own value.
    full = false;
    real.setItem('hilight-corrections', '{"other":1}');
    window.dispatchEvent(new StorageEvent('storage', { key: 'hilight-corrections' }));
    expect(readStored('hilight-corrections')).toBe('{"other":1}');

    // Storage cleared in another tab drops every unwritten copy.
    full = true;
    writeStored('hilight-font-size', '20');
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(readStored('hilight-font-size')).toBeNull();
  });
});

// These tests load the app's modules afresh (about two seconds alone): a busy machine needs more than 5 s.
describe('IndexedDB refused', { timeout: 20_000 }, () => {
  it('keeps words in memory, counts follow, one notice, and Back up holds them', async () => {
    refuseIndexedDB();
    const { state, vocabulary } = await freshModules();
    state.language.value = 'es';
    await expect(vocabulary.load('es')).resolves.toBeUndefined();

    const previous = await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    expect(previous).toEqual([{ word: 'casa', level: 0 }, { word: 'perro', level: 0 }]);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(vocabulary.saved('es')).toHaveLength(2);
    await vocabulary.set('es', [{ word: 'casa', level: 2 }]);
    expect(vocabulary.level('es', 'casa')).toBe(2);
    // The notice about storage covers the words: no second message per change.
    expect(shown(state)).toEqual([UNAVAILABLE]);

    const { makeBackup } = await import('../src/app/backup');
    const backup = await makeBackup();
    expect(backup.words).toEqual([
      { language: 'es', word: 'casa', level: 2, changed: expect.any(Number) },
      { language: 'es', word: 'perro', level: 2, changed: expect.any(Number) },
    ]);
  });

  it('keeps words imported from a backup in memory', async () => {
    refuseIndexedDB();
    const { vocabulary } = await freshModules();
    expect(await vocabulary.importRows([{ language: 'fr', word: 'chat', level: 2 }])).toBe(1);
    await vocabulary.load('fr');
    expect(vocabulary.level('fr', 'chat')).toBe(2);
  });

  it('treats a database at a newer version than the app as refused', async () => {
    const newer = await openDB('hilight-vocab', 5);
    newer.close();
    const { state, vocabulary } = await freshModules();
    await vocabulary.load('es');
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(shown(state)).toEqual([UNAVAILABLE]);
  });

  it('keeps the definition and dictionary-form caches silent', async () => {
    refuseIndexedDB();
    const { state } = await freshModules();
    const db = await import('../src/vocab/db');
    await expect(db.getLemmas('es')).rejects.toThrow();
    const { lookupWord } = await import('../src/dictionary/lookup');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    await lookupWord('es', 'casa');
    expect(shown(state)).toEqual([]);
  });
});

describe('saving words fails later', () => {
  it('keeps the level on the page, tells the reader once, and Back up holds the word', async () => {
    vi.doMock('../src/vocab/db', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../src/vocab/db')>()),
      putWords: vi.fn(async () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }),
    }));
    const { state, vocabulary } = await freshModules();
    await vocabulary.load('es');
    const heard = vi.fn();
    vocabulary.subscribe(heard);

    await expect(vocabulary.set('es', [{ word: 'casa', level: 1 }])).resolves.toEqual([{ word: 'casa', level: 0 }]);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(state.unsavedWarning.value?.message).toBe(NOT_SAVED);
    expect(state.unsavedWarning.value?.detail).toBe('This device is full. Back up now, then make room in Settings, on the Data tab.');

    // Put away, then another failed save of words: not shown again.
    state.putAwayUnsaved();
    await vocabulary.set('es', [{ word: 'perro', level: 2 }]);
    expect(vocabulary.level('es', 'perro')).toBe(2);
    expect(shown(state)).toEqual([]);

    const { makeBackup } = await import('../src/app/backup');
    expect((await makeBackup()).words).toEqual([
      { language: 'es', word: 'casa', level: 1, changed: expect.any(Number) },
      { language: 'es', word: 'perro', level: 2, changed: expect.any(Number) },
    ]);
  });

  it('leaves a word forgotten this session out of Back up when deleting it failed', async () => {
    const { vocabulary } = await freshModules();
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    const db = await import('../src/vocab/db');
    vi.spyOn(db, 'deleteWords').mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
    await vocabulary.set('es', [{ word: 'casa', level: 0 }]);
    expect(await db.getWords('es')).toHaveLength(2);

    const { makeBackup } = await import('../src/app/backup');
    expect((await makeBackup()).words).toEqual([{ language: 'es', word: 'perro', level: 2, changed: expect.any(Number) }]);
  });

  it('makes a backup from the message (story M7)', async () => {
    vi.doMock('../src/vocab/db', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../src/vocab/db')>()),
      putWords: vi.fn(async () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }),
    }));
    const downloadBackup = vi.fn(async () => {});
    vi.doMock('../src/app/backup', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/app/backup')>()), downloadBackup }));
    const { state, vocabulary } = await freshModules();
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    expect(state.unsavedWarning.value).not.toBeNull();
    state.backUpUnsaved();
    await vi.waitFor(() => expect(downloadBackup).toHaveBeenCalledOnce());
  });
});

/**
 * Resolves once an open of `name` reports being blocked. Its listener is added
 * before the page's own, and a promise resumes only after the whole event has
 * been dispatched, so the page has started its wait by then.
 */
function whenOpenBlocked(name: string): Promise<void> {
  const factory = indexedDB;
  return new Promise((resolve) => {
    vi.stubGlobal(
      'indexedDB',
      new Proxy(factory, {
        get(target, property) {
          if (property === 'open') {
            return (openedName: string, version?: number) => {
              const request = target.open(openedName, version);
              if (openedName === name) request.addEventListener('blocked', () => resolve(), { once: true });
              return request;
            };
          }
          const value: unknown = Reflect.get(target, property);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      }),
    );
  });
}

describe('an open blocked by another tab', () => {
  it('goes on without the database after a short wait and says to close other tabs', async () => {
    // Another tab of an older version, which does not close on versionchange.
    const older = await openDB('hilight-vocab', 2);
    const blocked = whenOpenBlocked('hilight-vocab');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { state, vocabulary } = await freshModules();
    const { BLOCKED_WAIT_MS } = await import('../src/vocab/db');
    const loaded = vocabulary.load('es');
    // The blocked event comes several tasks after the open, and when depends on the
    // test environment; the wait is counted from it.
    await blocked;
    await vi.advanceTimersByTimeAsync(BLOCKED_WAIT_MS);
    await loaded;
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(shown(state)).toEqual([BLOCKED]);
    older.close();
  });

  it('gives up on an open that never answers, says storage is refused, and does not wait again', async () => {
    const hanging = () => Object.assign(Object.create(IDBRequest.prototype) as IDBRequest, { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('indexedDB', { open: hanging });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { state, vocabulary } = await freshModules();
    const { OPEN_WAIT_MS } = await import('../src/vocab/db');
    const loaded = vocabulary.load('es');
    await vi.advanceTimersByTimeAsync(OPEN_WAIT_MS);
    await loaded;
    // No timer is advanced here: a second wait would never end.
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(shown(state)).toEqual([UNAVAILABLE]);
  });

  it('closes its own connection when a newer version needs the database', async () => {
    const { vocabulary } = await freshModules();
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    // Resolves only if this page's connection closes.
    const newer = await openDB('hilight-vocab', 4);
    expect(newer.version).toBe(4);
    newer.close();
  });
});

/** A stored file the browser can no longer read (its backing file was evicted). */
class EvictedBlob extends Blob {
  override slice(): Blob {
    return this;
  }
  override arrayBuffer(): Promise<ArrayBuffer> {
    return Promise.reject(new DOMException('The requested file could not be read.', 'NotReadableError'));
  }
}

describe('a stored book that cannot be read back', () => {
  for (const [name, file] of [
    ['an unreadable file', new EvictedBlob(['x'.repeat(100)])],
    ['a damaged zip', new Blob(['PK this is not a zip'])],
  ] as const) {
    it(`leaves ${name} on the upload screen with one message and forgets it`, async () => {
      const clearBook = vi.fn(async () => {});
      vi.doMock('../src/vocab/db', async (importOriginal) => ({
        ...(await importOriginal<typeof import('../src/vocab/db')>()),
        loadBook: vi.fn(async () => ({ file, name: 'book.epub', sectionIndex: 0, scrollFraction: 0 })),
        clearBook,
      }));
      const { state } = await freshModules();
      const { reader } = await import('../src/app/book-reader');
      const { restoreLastBook, RESTORE_FAILED } = await import('../src/app/open-book');
      await expect(restoreLastBook()).resolves.toBeUndefined();
      expect(reader.book.value).toBeNull();
      expect(shown(state)).toEqual([RESTORE_FAILED]);
      expect(clearBook).toHaveBeenCalledTimes(1);
    });
  }
});

// These tests load the app's modules afresh (about two seconds alone): a busy machine needs more than 5 s.
describe('the app with no storage at all', { timeout: 20_000 }, () => {
  it('renders the upload screen and says once that nothing is stored', async () => {
    refuseLocalStorage();
    refuseIndexedDB();
    vi.resetModules();
    const state = await import('../src/app/state');
    await import('../src/app/actions');
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { restoreLastBook } = await import('../src/app/open-book');
    await import('../src/app/corrections');
    const { App } = await import('../src/app/App');
    render(<App />);
    await vocabulary.load(state.language.value);
    await restoreLastBook();
    expect(await screen.findByRole('button', { name: 'Open a book' })).toBeTruthy();
    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
    expect(shown(state)).toEqual([UNAVAILABLE]);
  });
});
