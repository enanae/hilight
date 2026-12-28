import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backupMade, countChanges, remindIfDue } from '../src/app/backup-reminder';
import { BACKUP_REMINDER_KEY, changesSinceBackup } from '../src/app/backup-tally';
import { answer, putAway, requestForChapterEnd, waitingRequests } from '../src/app/requests';
import { backupRemind } from '../src/app/backup-settings';

let busy = false;
const isBusy = () => busy;
const backUp = vi.fn();
/** The reminder waiting for the next chapter end (story MA6), or null. */
const toast = () => waitingRequests.value.find((request) => request.id === 'backup') ?? null;

beforeEach(() => {
  localStorage.removeItem(BACKUP_REMINDER_KEY);
  waitingRequests.value = [];
  busy = false;
  backUp.mockClear();
});

afterEach(() => {
  waitingRequests.value = [];
});

describe('the backup reminder (story KW14: once a week, when many words changed)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z'), toFake: ['Date'] }));
  afterEach(() => {
    vi.useRealTimers();
    backupRemind.value = true;
  });

  it('comes a week after the first change when 20 or more words changed, with a Back up now button', () => {
    countChanges(25, isBusy, backUp);
    expect(toast()).toBeNull();
    vi.setSystemTime(Date.now() + 7 * DAY - 1000);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
    vi.setSystemTime(Date.now() + 1000);
    remindIfDue(isBusy, backUp);
    expect(toast()?.label).toBe('Back up now');
    expect(toast()?.message).toBe('25 words have changed, and you have no backup yet.');
    toast()!.run();
    expect(backUp).toHaveBeenCalledTimes(1);
  });

  it('says how long ago the last backup was', () => {
    backupMade();
    vi.setSystemTime(Date.now() + 9 * DAY);
    countChanges(46, isBusy, backUp);
    expect(toast()?.message).toBe('46 words have changed since your last backup, 9 days ago.');
  });

  it('does not come for fewer than 20 words, however long they wait', () => {
    countChanges(19, isBusy, backUp);
    vi.setSystemTime(Date.now() + 30 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
  });

  it('comes at most once a week, however many words change', () => {
    countChanges(30, isBusy, backUp);
    vi.setSystemTime(Date.now() + 7 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
    putAway(toast()!);
    countChanges(500, isBusy, backUp);
    vi.setSystemTime(Date.now() + 6 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
    vi.setSystemTime(Date.now() + DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
  });

  it('waits while a dialog is open or the word-by-word mode is on, and behind a more urgent request (MA6)', () => {
    countChanges(30, isBusy, backUp);
    vi.setSystemTime(Date.now() + 8 * DAY);
    busy = true;
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
    busy = false;
    const storage = { id: 'storage' as const, message: 'This browser may delete your words', label: 'Back up', run: () => {}, atRisk: true };
    waitingRequests.value = [storage];
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
    expect(requestForChapterEnd.value).toBe(storage);
  });

  it('starts counting again after a backup, which also takes the reminder away', () => {
    countChanges(200, isBusy, backUp);
    vi.setSystemTime(Date.now() + 8 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
    backupMade();
    expect(toast()).toBeNull();
    expect(changesSinceBackup()).toBe(0);
  });

  it('never comes when the reader turned it off in Settings (KW15)', () => {
    backupRemind.value = false;
    countChanges(300, isBusy, backUp);
    vi.setSystemTime(Date.now() + 30 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
  });

  it('comes again after a reload that took it away before it was answered, as Reload to update does (R22 ruth-3)', () => {
    countChanges(417, isBusy, backUp);
    vi.setSystemTime(Date.now() + 8 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()?.message).toBe('417 words have changed, and you have no backup yet.');
    // The page reloads: what waited in memory is gone, what is stored is kept.
    waitingRequests.value = [];
    vi.setSystemTime(Date.now() + 60_000);
    remindIfDue(isBusy, backUp);
    expect(toast()?.message).toBe('417 words have changed, and you have no backup yet.');
    // Answered, it waits a week again, reload or not.
    answer(toast()!);
    expect(backUp).toHaveBeenCalledTimes(1);
    waitingRequests.value = [];
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
  });

  it('comes after an update even when an older build marked it shown as the update offer took its place (R22 ruth-3)', () => {
    const now = Date.now();
    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify({ changed: 417, reminded: 417, since: now - 20 * DAY, remindedAt: now - 60_000 }));
    remindIfDue(isBusy, backUp);
    expect(toast()?.message).toBe('417 words have changed, and you have no backup yet.');
  });

  it('is not asked again while it waits, so the card showing it stays as it is', () => {
    countChanges(30, isBusy, backUp);
    vi.setSystemTime(Date.now() + 8 * DAY);
    remindIfDue(isBusy, backUp);
    const waiting = toast();
    countChanges(5, isBusy, backUp);
    expect(toast()).toBe(waiting);
  });

  it('keeps the count in localStorage, so a reload does not lose it', () => {
    countChanges(120, isBusy, backUp);
    expect(JSON.parse(localStorage.getItem(BACKUP_REMINDER_KEY)!)).toMatchObject({ changed: { words: 120 } });
    localStorage.setItem(BACKUP_REMINDER_KEY, 'not json');
    expect(changesSinceBackup()).toBe(0);
  });
});

describe('the vocabulary and the reminder', () => {
  it('counts each changed word once a change is stored', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    // The counting is wired up where the reader is made.
    await import('../src/app/actions');
    const before = changesSinceBackup();
    await vocabulary.set('fr', [
      { word: 'maison', level: 1 },
      { word: 'chien', level: 2 },
    ]);
    expect(changesSinceBackup()).toBe(before + 2);
    await vocabulary.set('fr', [
      { word: 'maison', level: 0 },
      { word: 'chien', level: 0 },
    ]);
  });

  it('a change put back as it was, level and date, leaves the count where it was (R22, stefan-2)', async () => {
    const { vocabulary, undoSet } = await import('../src/vocab/vocabulary');
    await import('../src/app/actions');
    await vocabulary.set('fr', [{ word: 'lune', level: 1 }]);
    backupMade();
    await vocabulary.set('fr', [{ word: 'soleil', level: 2 }]);
    expect(changesSinceBackup()).toBe(1);
    const previous = await vocabulary.set('fr', [{ word: 'lune', level: 3 }, { word: 'soleil', level: 3 }, { word: 'mer', level: 3 }]);
    expect(changesSinceBackup()).toBe(3);
    await undoSet(vocabulary, 'fr', previous)();
    expect(changesSinceBackup()).toBe(1);
    // Set back by the reader, on another day: the level is as in the backup, but the change is new.
    await vocabulary.set('fr', [{ word: 'lune', level: 2 }]);
    await vocabulary.set('fr', [{ word: 'lune', level: 1 }]);
    expect(changesSinceBackup()).toBe(2);
    await vocabulary.set('fr', ['lune', 'soleil'].map((word) => ({ word, level: 0 as const })));
  });

  it('a downloaded backup resets the count', async () => {
    const { downloadBackup } = await import('../src/app/backup');
    countChanges(50, isBusy, backUp);
    URL.createObjectURL = vi.fn(() => 'blob:backup');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await downloadBackup();
    expect(click).toHaveBeenCalledTimes(1);
    expect(changesSinceBackup()).toBe(0);
    click.mockRestore();
  });
});
