import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_REMINDER_KEY, backupMade, changesSinceBackup, countChanges, remindIfDue } from '../src/app/backup-reminder';
import { actionToast } from '../src/app/state';

let busy = false;
const isBusy = () => busy;
const backUp = vi.fn();
/** Read through a function, so that the type is not narrowed by an assignment above the read. */
const toast = () => actionToast.value;

beforeEach(() => {
  localStorage.removeItem(BACKUP_REMINDER_KEY);
  actionToast.value = null;
  busy = false;
  backUp.mockClear();
});

afterEach(() => {
  actionToast.value = null;
});

describe('the backup reminder', () => {
  it('comes once 200 words have been saved or changed since first use, with a Back up button that starts the backup', () => {
    countChanges(150, isBusy, backUp);
    expect(toast()).toBeNull();
    countChanges(49, isBusy, backUp);
    expect(toast()).toBeNull();
    countChanges(1, isBusy, backUp);
    expect(toast()?.label).toBe('Back up');
    expect(toast()?.message).toBe('200 words changed since your last backup. Back up, or move to another device.');
    toast()!.run();
    expect(backUp).toHaveBeenCalledTimes(1);
  });

  it('comes at most once per 200 changes', () => {
    countChanges(250, isBusy, backUp);
    expect(toast()).not.toBeNull();
    actionToast.value = null;
    countChanges(100, isBusy, backUp);
    expect(toast()).toBeNull();
    countChanges(100, isBusy, backUp);
    expect(toast()?.message).toBe('450 words changed since your last backup. Back up, or move to another device.');
  });

  it('waits while a dialog is open or the word-by-word mode is on, and comes when that is over', () => {
    busy = true;
    countChanges(300, isBusy, backUp);
    expect(toast()).toBeNull();
    busy = false;
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
  });

  it('does not push away a message that is already waiting for the reader', () => {
    const waiting = { message: 'Could not save your words', label: 'Open vocabulary', run: () => {} };
    actionToast.value = waiting;
    countChanges(300, isBusy, backUp);
    expect(toast()).toBe(waiting);
  });

  it('starts counting again after a backup, which also takes the reminder away', () => {
    countChanges(200, isBusy, backUp);
    expect(toast()).not.toBeNull();
    backupMade();
    expect(toast()).toBeNull();
    expect(changesSinceBackup()).toBe(0);
    countChanges(199, isBusy, backUp);
    expect(toast()).toBeNull();
  });

  it('keeps the count in localStorage, so a reload does not lose it', () => {
    countChanges(120, isBusy, backUp);
    expect(JSON.parse(localStorage.getItem(BACKUP_REMINDER_KEY)!)).toMatchObject({ changed: 120, reminded: 0 });
    localStorage.setItem(BACKUP_REMINDER_KEY, 'not json');
    expect(changesSinceBackup()).toBe(0);
  });
});

describe('the reminder after time has passed', () => {
  const DAY = 24 * 60 * 60 * 1000;
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-01T10:00:00Z'), toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('comes when 10 or more changed words have waited three days, on the next start', () => {
    countChanges(12, isBusy, backUp);
    vi.setSystemTime(Date.now() + 3 * DAY - 1000);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
    vi.setSystemTime(Date.now() + 1000);
    remindIfDue(isBusy, backUp);
    expect(toast()?.message).toBe('12 words changed since your last backup. Back up, or move to another device.');
  });

  it('counts the days from the first change after a backup, not the last one', () => {
    countChanges(5, isBusy, backUp);
    vi.setSystemTime(Date.now() + 2 * DAY);
    countChanges(5, isBusy, backUp);
    vi.setSystemTime(Date.now() + DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
  });

  it('does not come for fewer than 10 words, or with no change since the backup', () => {
    countChanges(9, isBusy, backUp);
    vi.setSystemTime(Date.now() + 10 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
    countChanges(30, isBusy, backUp);
    backupMade();
    vi.setSystemTime(Date.now() + 10 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
  });

  it('comes again after three more days, not on every start', () => {
    countChanges(20, isBusy, backUp);
    vi.setSystemTime(Date.now() + 3 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
    actionToast.value = null;
    vi.setSystemTime(Date.now() + DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).toBeNull();
    vi.setSystemTime(Date.now() + 2 * DAY);
    remindIfDue(isBusy, backUp);
    expect(toast()).not.toBeNull();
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
