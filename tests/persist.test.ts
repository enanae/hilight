import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepStoredData } from '../src/app/persist';

afterEach(() => vi.unstubAllGlobals());

const withStorage = (storage: unknown) => vi.stubGlobal('navigator', { storage });

describe('asking the browser to keep stored data', () => {
  it('asks when the data is not kept yet', async () => {
    const persist = vi.fn(async () => true);
    withStorage({ persisted: async () => false, persist });
    expect(await keepStoredData()).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('does not ask again once granted', async () => {
    const persist = vi.fn(async () => true);
    withStorage({ persisted: async () => true, persist });
    expect(await keepStoredData()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it('goes on without it where the browser has no such request or it fails', async () => {
    withStorage(undefined);
    expect(await keepStoredData()).toBe(false);
    withStorage({ persist: async () => Promise.reject(new Error('no')) });
    expect(await keepStoredData()).toBe(false);
  });
});
