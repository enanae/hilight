import { beforeEach, describe, expect, it } from 'vitest';
import { BACKUP_REMINDER_KEY, backupMade, changesSinceBackup, countWordChanges, MOST_LISTED } from '../src/app/backup-reminder';

const busy = () => true;
const noBackUp = () => {};
const marked = (word: string) => ({ word, before: { level: 0 }, after: { level: 2, changed: 1_700_000_000_000 } });
const unmarked = (word: string) => ({ word, before: { level: 2, changed: 1_700_000_000_000 }, after: { level: 0 } });

describe('the count of words changed since the last backup, with a very large vocabulary', () => {
  beforeEach(() => backupMade());

  it('stays small in localStorage when 200,000 words change at once, as when a big backup is added', () => {
    const words = Array.from({ length: 200_000 }, (_, i) => `w${i}`);
    countWordChanges('es', words.map(marked), busy, noBackUp);

    expect(changesSinceBackup()).toBe(200_000);
    expect(localStorage.getItem(BACKUP_REMINDER_KEY)!.length).toBeLessThan(100_000);
  });

  it('still takes a listed word off the count when its change is undone', () => {
    countWordChanges('es', [marked('casa')], busy, noBackUp);
    countWordChanges('es', [unmarked('casa')], busy, noBackUp);

    expect(changesSinceBackup()).toBe(0);
  });

  it('keeps the count of an oversized list stored by an earlier version, and stores it small again', () => {
    const words = Object.fromEntries(Array.from({ length: MOST_LISTED + 500 }, (_, i) => [`es\nw${i}`, null]));
    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify({ changed: 3, words, reminded: 0 }));
    countWordChanges('es', [marked('nueva')], busy, noBackUp);

    expect(changesSinceBackup()).toBe(MOST_LISTED + 500 + 3 + 1);
    expect(Object.keys(JSON.parse(localStorage.getItem(BACKUP_REMINDER_KEY)!).words)).toHaveLength(MOST_LISTED);
  });
});
