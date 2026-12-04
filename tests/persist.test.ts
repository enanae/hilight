import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_REMINDER_KEY, backupMade, countChanges } from '../src/app/backup-reminder';
import { keepStoredData, KEEP_DATA_NOTE_KEY, NOT_KEPT, NOT_KEPT_IN_SAFARI, tellIfDataNotKept } from '../src/app/persist';
import { actionToast } from '../src/app/state';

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

describe('telling the reader when the browser did not promise to keep the data', () => {
  const backUp = vi.fn();
  /** Read through a function, so that the type is not narrowed by an assignment above the read. */
  const toast = () => actionToast.value;
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const withUserAgent = (userAgent: string) =>
    vi.stubGlobal('navigator', { ...navigator, userAgent, maxTouchPoints: 5, standalone: false });

  beforeEach(() => {
    localStorage.removeItem(KEEP_DATA_NOTE_KEY);
    localStorage.removeItem(BACKUP_REMINDER_KEY);
    actionToast.value = null;
    backUp.mockClear();
  });
  afterEach(() => {
    actionToast.value = null;
  });

  it('says so once, with a Back up button, when there are words in no backup', () => {
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(false, backUp);
    expect(toast()?.message).toBe(NOT_KEPT);
    expect(toast()?.label).toBe('Back up');
    toast()!.run();
    expect(backUp).toHaveBeenCalledOnce();
    actionToast.value = null;
    tellIfDataNotKept(false, backUp);
    expect(toast()).toBeNull();
  });

  it('names Safari, its seven days and the Home Screen in a Safari tab on an iPhone', () => {
    withUserAgent(IPHONE);
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(false, backUp);
    expect(toast()?.message).toBe(NOT_KEPT_IN_SAFARI);
  });

  it('says nothing when the data is kept, when every word is in a backup, or while another message waits', () => {
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(true, backUp);
    expect(toast()).toBeNull();
    backupMade();
    tellIfDataNotKept(false, backUp);
    expect(toast()).toBeNull();
    countChanges(3, () => true, backUp);
    const waiting = { message: 'Could not save your words', label: 'Back up', run: () => {} };
    actionToast.value = waiting;
    tellIfDataNotKept(false, backUp);
    expect(toast()).toBe(waiting);
    actionToast.value = null;
    tellIfDataNotKept(false, backUp);
    expect(toast()?.message).toBe(NOT_KEPT);
  });

  it('waits for a later start after a storage problem this page load, so that one storage message shows at a time (story M7)', async () => {
    vi.resetModules();
    const storage = await import('../src/storage');
    const persist = await import('../src/app/persist');
    const reminder = await import('../src/app/backup-reminder');
    const state = await import('../src/app/state');
    localStorage.removeItem(persist.KEEP_DATA_NOTE_KEY);
    state.actionToast.value = null;
    reminder.countChanges(3, () => true, () => {});
    storage.reportStorageProblem('unavailable');
    state.actionToast.value = null;
    persist.tellIfDataNotKept(false, () => {});
    expect(state.actionToast.value).toBeNull();
    expect(localStorage.getItem(persist.KEEP_DATA_NOTE_KEY)).toBeNull();
  });
});
