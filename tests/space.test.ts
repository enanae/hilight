// Room on the device (R22 mats-2): a warning before it is full, what takes the room, and freeing the parts that can go.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-09T20:00:00Z');

async function fresh() {
  vi.resetModules();
  const space = await import('../src/app/space');
  const state = await import('../src/app/state');
  const diary = await import('../src/app/diary');
  return { space, state, diary };
}

const copy = (daysAgo: number) => JSON.stringify({ kept: new Date(NOW - daysAgo * DAY).toISOString(), words: [['casa', 1]] });

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('indexedDB', new IDBFactory());
});

describe('nearly full', () => {
  it('from 90% of the room, or with under 20 MB left', async () => {
    const { space } = await fresh();
    expect(space.nearlyFull(null)).toBe(false);
    expect(space.nearlyFull({ usage: 98, quota: 100 })).toBe(true);
    expect(space.nearlyFull({ usage: 50e6, quota: 1e9 })).toBe(false);
    expect(space.nearlyFull({ usage: 990e6, quota: 1000e6 })).toBe(true);
    expect(space.nearlyFull({ usage: 1e6, quota: 15e6 })).toBe(true);
  });

  it('is said at start with Make room, which opens Settings at Data', async () => {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ usage: 98e6, quota: 100e6 }) } });
    const { space, state } = await fresh();
    expect(await space.warnIfNearlyFull()).toBe(true);
    expect(state.actionToast.value?.message).toBe('This device is nearly full, so HiLight may soon be unable to save your changes.');
    state.actionToast.value?.run();
    expect(state.modal.value).toBe('settings');
  });

  it('is not said with room to spare', async () => {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ usage: 12e6, quota: 2e9 }) } });
    const { space, state } = await fresh();
    expect(await space.warnIfNearlyFull()).toBe(false);
    expect(state.actionToast.value).toBeNull();
  });
});

describe('copies of the words kept before a join', () => {
  it('go 30 days after their levels were checked, 90 days after in any case', async () => {
    localStorage.setItem('hilight-words-before-forms:es', copy(40));
    localStorage.setItem('hilight-words-before-forms:de', copy(40));
    localStorage.setItem('hilight-words-before-forms:fr', copy(100));
    localStorage.setItem('hilight-words-before-forms:it', copy(5));
    localStorage.setItem('hilight-levels-given-back', JSON.stringify({ es: '2026-11-01T00:00:00Z', it: '2026-12-08T00:00:00Z' }));
    const { space } = await fresh();
    expect(space.dropOldWordCopies(NOW)).toBe(2);
    expect(localStorage.getItem('hilight-words-before-forms:es')).toBeNull();
    expect(localStorage.getItem('hilight-words-before-forms:fr')).toBeNull();
    expect(localStorage.getItem('hilight-words-before-forms:de')).not.toBeNull();
    expect(localStorage.getItem('hilight-words-before-forms:it')).not.toBeNull();
  });

  it('are listed with their size and can be removed by hand', async () => {
    localStorage.setItem('hilight-words-before-forms:es', copy(5));
    const { space } = await fresh();
    const part = (await space.spaceParts(NOW)).find((p) => p.name === 'Older copy of your Spanish words')!;
    expect(part.bytes).toBe(copy(5).length * 2);
    await space.freePart(part);
    expect(localStorage.getItem('hilight-words-before-forms:es')).toBeNull();
  });
});

describe('what takes the room', () => {
  it('lists the reading diary with its older entries, which can be removed, and notes, which stay', async () => {
    const { space, diary } = await fresh();
    const sitting = (id: string, end: number) => ({ id, language: 'es', book: 'b', title: 'Libro', start: end - 60_000, end, startSection: 0, endSection: 0, words: [{ word: 'casa', looked: true as const }] });
    diary.sittings.value = [sitting('old', NOW - 300 * DAY), sitting('new', NOW - DAY)];
    const { writeSittings } = await import('../src/diary/sittings');
    writeSittings(diary.sittings.value);
    const { notes } = await import('../src/notes/notes');
    await notes.set('es', 'casa', 'una nota');

    const parts = await space.spaceParts(NOW);
    const diaryPart = parts.find((p) => p.key === 'diary')!;
    expect(diaryPart.hint).toBe('1 reading session is older than 6 months.');
    expect(diaryPart.freeLabel).toBe('Remove older sessions');
    expect(parts.find((p) => p.key === 'notes')?.free).toBeUndefined();

    const left = await space.freePart(diaryPart);
    expect(left).toMatchObject({ key: 'diary', hint: 'Every reading session is from the last 6 months.' });
    expect(left?.free).toBeUndefined();
    expect(diary.sittings.value.map((s) => s.id)).toEqual(['new']);
  });
});
