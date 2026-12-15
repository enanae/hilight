// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

/** storage.ts fresh, with its retry timer on fake time. */
async function fresh() {
  vi.resetModules();
  return import('../src/storage');
}

describe('changes that waited for room (safety epic, S5)', () => {
  afterEach(() => vi.useRealTimers());

  it('are tried again every so often, until nothing waits; then the reader hears it once', async () => {
    vi.useFakeTimers();
    const storage = await fresh();
    let room = false;
    const retry = vi.fn(async () => room);
    const recovered = vi.fn();
    storage.onRetrySaving(retry);
    storage.onSavingRecovered(recovered);

    storage.reportStorageProblem('words-not-saved');
    await vi.advanceTimersByTimeAsync(storage.RETRY_SAVING_MS);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(recovered).not.toHaveBeenCalled();

    room = true;
    await vi.advanceTimersByTimeAsync(storage.RETRY_SAVING_MS);
    expect(recovered).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(storage.RETRY_SAVING_MS * 3);
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it('are tried at once when another store\'s write goes through', async () => {
    const storage = await fresh();
    const retry = vi.fn(async () => true);
    const recovered = vi.fn();
    storage.onRetrySaving(retry);
    storage.onSavingRecovered(recovered);
    storage.reportStorageProblem('notes-not-saved');
    storage.storedOnce();
    await vi.waitFor(() => expect(recovered).toHaveBeenCalledTimes(1));
  });

  it('may be reported again after saving worked again', async () => {
    const storage = await fresh();
    const heard = vi.fn();
    storage.onRetrySaving(async () => true);
    storage.onStorageProblem(heard);
    storage.reportStorageProblem('phrases-not-saved');
    storage.reportStorageProblem('phrases-not-saved');
    expect(heard).toHaveBeenCalledTimes(1);
    await storage.retrySaving();
    storage.reportStorageProblem('phrases-not-saved');
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('do nothing while nothing waits', async () => {
    const storage = await fresh();
    const retry = vi.fn(async () => true);
    storage.onRetrySaving(retry);
    storage.storedOnce();
    await storage.retrySaving();
    expect(retry).not.toHaveBeenCalled();
  });
});
