import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backupMade, countChanges } from '../src/app/backup-reminder';
import { BACKUP_REMINDER_KEY } from '../src/app/backup-tally';
import { keepStoredData, KEEP_DATA_NOTE_KEY, tellIfDataNotKept } from '../src/app/persist';
import { answer, putAway, waitingRequests } from '../src/app/requests';

afterEach(() => vi.unstubAllGlobals());

const WHY_BACK_UP = 'Some of your words or phrases are not in a backup yet. With a backup, you can get them back if this computer is lost or breaks, or if the data in this browser is deleted.';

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
  /** The note waiting for the next chapter end (story MA6), or null. */
  const toast = () => waitingRequests.value.find((request) => request.id === 'storage') ?? null;
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const withUserAgent = (userAgent: string) =>
    vi.stubGlobal('navigator', { ...navigator, userAgent, maxTouchPoints: 5, standalone: false });

  beforeEach(() => {
    localStorage.removeItem(KEEP_DATA_NOTE_KEY);
    localStorage.removeItem(BACKUP_REMINDER_KEY);
    waitingRequests.value = [];
    backUp.mockClear();
  });
  afterEach(() => {
    waitingRequests.value = [];
  });

  it('says so once, with a Back up button, when there are words in no backup', () => {
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(false, backUp);
    expect(toast()?.message).toBe(WHY_BACK_UP);
    expect(toast()?.label).toBe('Back up now');
    answer(toast()!);
    expect(backUp).toHaveBeenCalledOnce();
    tellIfDataNotKept(false, backUp);
    expect(toast()).toBeNull();
  });

  it('counts as said only once answered or put away: a start before the chapter end asks again (MA6)', () => {
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(false, backUp);
    expect(localStorage.getItem(KEEP_DATA_NOTE_KEY)).toBeNull();
    putAway(toast()!);
    expect(localStorage.getItem(KEEP_DATA_NOTE_KEY)).toBe('answered');
  });

  it("asks once more after an older build marked it said as it appeared, since an update offer could take its place unseen (R22 ruth-3)", () => {
    countChanges(3, () => true, backUp);
    localStorage.setItem(KEEP_DATA_NOTE_KEY, 'shown');
    tellIfDataNotKept(false, backUp);
    expect(toast()?.message).toBe(WHY_BACK_UP);
    putAway(toast()!);
    tellIfDataNotKept(false, backUp);
    expect(toast()).toBeNull();
  });

  it('names Safari and its seven days in a Safari tab on an iPhone', () => {
    withUserAgent(IPHONE);
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(false, backUp);
    expect(toast()?.message).toBe('Make a backup before you go more than a week without opening HiLight. In Safari, data from a website is deleted after seven days without a visit. With a backup, you can get your words back.');
  });

  it('waits for a chapter end, and comes sooner only where the words are deleted after seven days', () => {
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(false, backUp);
    expect(toast()?.atRisk).toBe(false);
    waitingRequests.value = [];
    withUserAgent(IPHONE);
    tellIfDataNotKept(false, backUp);
    expect(toast()?.atRisk).toBe(true);
  });

  it('says nothing when the data is kept, when every word is in a backup, or while it waits already', () => {
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(true, backUp);
    expect(toast()).toBeNull();
    backupMade();
    tellIfDataNotKept(false, backUp);
    expect(toast()).toBeNull();
    countChanges(3, () => true, backUp);
    tellIfDataNotKept(false, backUp);
    const waiting = toast();
    tellIfDataNotKept(false, backUp);
    expect(toast()).toBe(waiting);
    expect(toast()?.message).toBe(WHY_BACK_UP);
  });

  it('waits for a later start after a storage problem this page load, so that one storage message shows at a time (story M7)', async () => {
    vi.resetModules();
    const storage = await import('../src/storage');
    const persist = await import('../src/app/persist');
    const reminder = await import('../src/app/backup-reminder');
    const requests = await import('../src/app/requests');
    await import('../src/app/state');
    localStorage.removeItem(persist.KEEP_DATA_NOTE_KEY);
    reminder.countChanges(3, () => true, () => {});
    storage.reportStorageProblem('unavailable');
    persist.tellIfDataNotKept(false, () => {});
    expect(requests.waitingRequests.value.some((r) => r.id === 'storage')).toBe(false);
    expect(localStorage.getItem(persist.KEEP_DATA_NOTE_KEY)).toBeNull();
  });
});
