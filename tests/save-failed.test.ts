// The one way a failed save is said (R22 mats-1): storage.ts's saveFailed, and the message state.ts makes of it.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ownLocalStorage = Object.getOwnPropertyDescriptor(window, 'localStorage');

/** A localStorage that reads, and refuses writes for want of space while `full.now` is true. */
function fillableLocalStorage(): { now: boolean } {
  const full = { now: true };
  const real = window.localStorage;
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => real.getItem(key),
      setItem: (key: string, value: string) => {
        if (full.now) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        real.setItem(key, value);
      },
      removeItem: (key: string) => real.removeItem(key),
    },
  });
  return full;
}

async function fresh() {
  vi.resetModules();
  const storage = await import('../src/storage');
  const state = await import('../src/app/state');
  return { storage, state };
}

const quota = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('indexedDB', new IDBFactory());
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ownLocalStorage) Object.defineProperty(window, 'localStorage', ownLocalStorage);
});

describe('unsavedMessage', () => {
  it('names what was not saved, why, and what to do, in a short line', async () => {
    const { state } = await fresh();
    expect(state.unsavedMessage(['words'], true)).toEqual({ message: 'Your words are not saved.', detail: 'This device is full. Back up now, then make room in Settings.' });
    expect(state.unsavedMessage(['words', 'notes'], true).message).toBe('Your words and notes are not saved.');
    expect(state.unsavedMessage(['words', 'notes', 'place'], true).message).toBe('Your words, notes and other changes are not saved.');
    expect(state.unsavedMessage(['diary'], false)).toEqual({ message: 'Your reading diary is not saved.', detail: 'Back up now to keep them. HiLight will try again.' });
  });
});

describe('saveFailed', () => {
  it('says at once, in one message, every kind of change that could not be saved', async () => {
    const { storage, state } = await fresh();
    storage.saveFailed('words', quota());
    expect(state.unsavedWarning.value?.message).toBe('Your words are not saved.');
    // A note fails after the words: the message names both, not the note alone (Mats saw only notes named).
    storage.saveFailed('notes', quota());
    expect(state.unsavedWarning.value?.message).toBe('Your words and notes are not saved.');
    expect(state.toasts.value).toEqual([]);
  });

  it('knows a full device from an error that wraps the refusal', async () => {
    const { storage, state } = await fresh();
    storage.saveFailed('phrases', { name: 'AbortError', error: quota() });
    expect(state.unsavedWarning.value?.full).toBe(true);
    expect(storage.isQuotaError(new Error('other'))).toBe(false);
  });

  it('does not say it was saved when the cause is unknown', async () => {
    const { storage, state } = await fresh();
    storage.saveFailed('practice', new Error('lost'));
    expect(state.unsavedWarning.value).toMatchObject({ things: ['practice'], full: false, message: 'Your practice results are not saved.' });
  });

  it('stays away once put away, until something else fails', async () => {
    const { storage, state } = await fresh();
    storage.saveFailed('words', quota());
    state.putAwayUnsaved();
    expect(state.unsavedWarning.value).toBeNull();
    storage.saveFailed('words', quota());
    expect(state.unsavedWarning.value).toBeNull();
    storage.saveFailed('place', quota());
    expect(state.unsavedWarning.value?.message).toBe('Your words and place in the book are not saved.');
  });

  it('keeps a setting refused for space, writes it once there is room, and says so', async () => {
    const full = fillableLocalStorage();
    const { storage, state } = await fresh();
    expect(storage.writeStored('hilight-practice', '{"es":{}}')).toBe(false);
    expect(storage.writeStored('hilight-diary', '[]')).toBe(false);
    // (The defaults written at start, none stored yet, are named as settings too.)
    expect(state.unsavedWarning.value?.things).toEqual(expect.arrayContaining(['practice', 'diary']));
    expect(state.unsavedWarning.value?.message).toMatch(/^Your practice results, reading diary and other changes are not saved/);
    // Read back from memory meanwhile, so a backup made now holds it.
    expect(storage.readStored('hilight-practice')).toBe('{"es":{}}');

    await storage.retrySaving();
    expect(state.unsavedWarning.value).not.toBeNull();

    full.now = false;
    await storage.retrySaving();
    expect(localStorage.getItem('hilight-practice')).toBe('{"es":{}}');
    expect(localStorage.getItem('hilight-diary')).toBe('[]');
    expect(state.unsavedWarning.value).toBeNull();
    expect(state.toasts.value.map((t) => t.message)).toEqual([state.SAVED_AGAIN]);
  });
});
