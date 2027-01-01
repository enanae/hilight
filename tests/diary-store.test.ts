// The reading diary in IndexedDB (R22 mats-2): moved out of localStorage, whose few megabytes a long diary filled.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sitting } from '../src/diary/sittings';

const sitting = (id: string, start: number): Sitting => ({ id, language: 'es', book: 'b', title: 'Libro', start, end: start + 60_000, startSection: 0, endSection: 1, words: [{ word: 'casa', from: 0, to: 1 }] });

async function fresh() {
  vi.resetModules();
  const db = await import('../src/diary/db');
  const store = await import('../src/diary/sittings');
  const storage = await import('../src/storage');
  return { db, store, storage };
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('indexedDB', new IDBFactory());
});

describe('the diary store', () => {
  it('moves the diary kept in localStorage into the database once, and frees localStorage', async () => {
    localStorage.setItem('hilight-diary', JSON.stringify([sitting('a', 1), sitting('b', 2)]));
    const { db, store } = await fresh();
    expect(store.readSittings().map((s) => s.id)).toEqual(['a', 'b']);
    expect((await store.loadSittings()).map((s) => s.id)).toEqual(['a', 'b']);
    expect((await db.getSittings()).map((s) => s.id).sort()).toEqual(['a', 'b']);
    expect(localStorage.getItem('hilight-diary')).toBeNull();

    // A new page reads it from the database.
    const again = await fresh();
    expect((await again.store.loadSittings()).map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('keeps a sitting begun before the read, with the stored ones', async () => {
    const first = await fresh();
    await first.store.loadSittings();
    first.store.writeSittings([sitting('a', 1)]);
    await vi.waitFor(async () => expect(await first.db.getSittings()).toHaveLength(1));

    const { db, store } = await fresh();
    store.writeSittings([sitting('new', 5)]);
    expect((await store.loadSittings()).map((s) => s.id)).toEqual(['a', 'new']);
    await vi.waitFor(async () => expect((await db.getSittings()).map((s) => s.id).sort()).toEqual(['a', 'new']));
  });

  it('keeps a sitting written while the database is being read', async () => {
    const { db, store } = await fresh();
    const reading = store.loadSittings();
    store.writeSittings([sitting('during', 1)]);
    expect((await reading).map((s) => s.id)).toEqual(['during']);
    await vi.waitFor(async () => expect((await db.getSittings()).map((s) => s.id)).toEqual(['during']));
  });

  it('writes only the sittings that changed, and removes those dropped', async () => {
    const { db, store } = await fresh();
    await store.loadSittings();
    const a = sitting('a', 1);
    store.writeSittings([a, sitting('b', 2)]);
    await vi.waitFor(async () => expect(await db.getSittings()).toHaveLength(2));
    const write = vi.spyOn(db, 'writeSittingRows');
    store.writeSittings([a, sitting('c', 3)]);
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    expect(write.mock.calls[0]![0].map((s) => s.id)).toEqual(['c']);
    expect(write.mock.calls[0]![1]).toEqual(['b']);
  });

  it('says a write that failed, keeps the sitting in memory and stores it once there is room', async () => {
    const { db, store, storage } = await fresh();
    await store.loadSittings();
    const heard: string[] = [];
    storage.onStorageProblem((p) => heard.push(p));
    const write = vi.spyOn(db, 'writeSittingRows').mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
    store.writeSittings([sitting('a', 1)]);
    await vi.waitFor(() => expect(heard).toContain('diary-not-saved'));
    expect(storage.storageFull()).toBe(true);
    expect(store.readSittings().map((s) => s.id)).toEqual(['a']);
    await storage.retrySaving();
    expect(write).toHaveBeenCalledTimes(2);
    expect((await db.getSittings()).map((s) => s.id)).toEqual(['a']);
  });

  it('has the sittings read in another tab, and lets go of those removed there', async () => {
    const [here, there] = [await fresh(), await fresh()];
    await Promise.all([here.store.loadSittings(), there.store.loadSittings()]);
    const heard = vi.fn();
    here.store.onSittingsElsewhere(heard);
    here.store.writeSittings([sitting('here', 1)]);
    await vi.waitFor(() => expect(there.store.readSittings()).toHaveLength(1));
    there.store.writeSittings([...there.store.readSittings(), sitting('there', 2)]);
    await vi.waitFor(() => expect(here.store.readSittings().map((s) => s.id)).toEqual(['here', 'there']));
    expect(heard).toHaveBeenLastCalledWith(here.store.readSittings());
    there.store.writeSittings([sitting('there', 2)]);
    await vi.waitFor(() => expect(here.store.readSittings().map((s) => s.id)).toEqual(['there']));
  });
});
