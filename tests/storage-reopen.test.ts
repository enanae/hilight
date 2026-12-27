// A database whose open hung is opened again at the next retry of waiting changes (20 Dec 2026). Before, an open that
// was blocked or hung stayed failed for the whole visit, while the warning said "It tries again every 20 seconds": in
// the iPhone simulator the reading log was "not saved" for minutes, and every retry failed at once without trying.
import { afterEach, describe, expect, it, vi } from 'vitest';

const idb = vi.hoisted(() => ({ opens: 0, hang: true, stored: [] as unknown[] }));

vi.mock('idb', () => ({
  unwrap: (database: unknown) => ({ ...(database as object) }),
  openDB: vi.fn(() => {
    idb.opens++;
    if (idb.hang) return new Promise(() => {});
    const store = { put: async (row: unknown) => void idb.stored.push(row), delete: async () => undefined };
    return Promise.resolve({
      version: 1,
      objectStoreNames: { contains: () => true },
      transaction: () => ({ store, done: Promise.resolve() }),
      close: () => undefined,
    });
  }),
}));

afterEach(() => {
  vi.useRealTimers();
});

describe('a database whose open hung', () => {
  it('fails at once while it waits, then opens again when the waiting changes are tried again', async () => {
    vi.useFakeTimers();
    const { writeSittingRows } = await import('../src/diary/db');
    const { OPEN_WAIT_MS } = await import('../src/vocab/db');
    const { retrySaving, saveFailed } = await import('../src/storage');
    const sitting = { id: 's1' } as never;

    const first = writeSittingRows([sitting], []).catch((error: Error) => error);
    await vi.advanceTimersByTimeAsync(OPEN_WAIT_MS);
    expect(await first).toBeInstanceOf(Error);
    // Kept as failed: the next use does not wait again for an open that hangs.
    await expect(writeSittingRows([sitting], [])).rejects.toThrow();
    expect(idb.opens).toBe(1);

    // The reading log waits unsaved, so the changes are tried again every 20 seconds; this time the open works.
    saveFailed('diary', new Error('did not open'));
    idb.hang = false;
    await retrySaving();
    await writeSittingRows([sitting], []);
    expect(idb.opens).toBe(2);
    expect(idb.stored).toEqual([sitting]);
  });
});
