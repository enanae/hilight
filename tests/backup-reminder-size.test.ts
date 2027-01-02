import { beforeEach, describe, expect, it } from 'vitest';
import { backupMade, countSaved, type SavedChange } from '../src/app/backup-reminder';
import { BACKUP_REMINDER_KEY, changesSinceBackup, MOST_LISTED } from '../src/app/backup-tally';

const marked = (key: string): SavedChange => ({ key, before: [0, 0], after: [2, 1_700_000_000_000] });
const unmarked = (key: string): SavedChange => ({ key, before: [2, 1_700_000_000_000], after: [0, 0] });

describe('the count of words changed since the last backup, with a very large vocabulary', () => {
  beforeEach(() => backupMade());

  it('stays small in localStorage when 200,000 words change at once, as when a big backup is added', () => {
    const words = Array.from({ length: 200_000 }, (_, i) => `w${i}`);
    countSaved('words', 'es', words.map(marked));

    expect(changesSinceBackup()).toBe(200_000);
    expect(localStorage.getItem(BACKUP_REMINDER_KEY)!.length).toBeLessThan(100_000);
  });

  it('still takes a listed word off the count when its change is undone', () => {
    countSaved('words', 'es', [marked('casa')]);
    countSaved('words', 'es', [unmarked('casa')]);

    expect(changesSinceBackup()).toBe(0);
  });

  it('keeps the count of an oversized list stored by an earlier version, and stores it small again', () => {
    const words = Object.fromEntries(Array.from({ length: MOST_LISTED + 500 }, (_, i) => [`es\nw${i}`, null]));
    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify({ changed: 3, words, reminded: 0 }));
    countSaved('words', 'es', [marked('nueva')]);

    expect(changesSinceBackup()).toBe(MOST_LISTED + 500 + 3 + 1);
    expect(Object.keys(JSON.parse(localStorage.getItem(BACKUP_REMINDER_KEY)!).words)).toHaveLength(MOST_LISTED);
  });
});
