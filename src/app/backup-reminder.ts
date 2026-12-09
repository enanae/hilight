/**
 * A reminder to back up (story KW14), one rule: once a week, when many words changed since the last backup. It is
 * the same rule the start page's Backups line follows, and it comes at a chapter's end (it waits in the requests
 * queue, story MA6), never while a dialog is open or during the word-by-word mode. Safari, in a browser tab, may
 * delete a site's data after seven days without a visit: the weekly rule covers that too. A finished backup starts
 * the count again. The reader can turn the reminder off in Settings (KW15). The counts are kept in localStorage, so
 * they survive reloads.
 */
import { readStored, writeStored } from '../storage';
import { signal } from '@preact/signals';
import { ask, withdraw, type RequestAnswerAt } from './requests';
import { backupRemind } from './backup-settings';
import { formatCount } from './format';

/** "today", "yesterday", "9 days ago". */
export function daysAgoText(at: number, now: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const days = Math.max(0, Math.round(day(now) - day(at)));
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${formatCount(days)} days ago`;
}

/** Bumped when a copy is saved, for the places that say when the last one was. */
export const copySavedVersion = signal(0);

export const BACKUP_REMINDER_KEY = 'hilight-backup-reminder';
/** The least time between reminders, and since the last backup (or the first change, with none). */
export const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** How many changed words count as many. */
export const REMIND_AFTER_CHANGES = 20;

interface Tally {
  /** Words saved or changed since the last backup. */
  changed: number;
  /** `changed` when the reminder was last shown. */
  reminded: number;
  /** When the first of the `changed` words was changed (ms since 1970), if any is. */
  since?: number;
  /** When the reminder was last shown. */
  remindedAt?: number;
  /** When a copy was last saved here (story KW5). */
  savedAt?: number;
}

const count = (value: unknown): number => (Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0);
const time = (value: unknown): number | undefined => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : undefined);

function read(): Tally {
  try {
    const parsed = JSON.parse(readStored(BACKUP_REMINDER_KEY) ?? 'null') as Record<string, unknown> | null;
    const changed = count(parsed?.changed);
    return {
      changed,
      reminded: Math.min(count(parsed?.reminded), changed),
      since: time(parsed?.since),
      remindedAt: time(parsed?.remindedAt),
      savedAt: time(parsed?.savedAt),
    };
  } catch {
    return { changed: 0, reminded: 0 };
  }
}

function write(tally: Tally): void {
  writeStored(BACKUP_REMINDER_KEY, JSON.stringify(tally));
}

/** Words saved or changed since the last backup. */
export function changesSinceBackup(): number {
  return read().changed;
}

/**
 * Count `n` changed words, then show the reminder if it is due and `busy()`
 *  (a dialog open, the word-by-word mode on) is false. `backUp` starts the download.
 */
export function countChanges(n: number, busy: () => boolean, backUp: (at?: RequestAnswerAt) => void): void {
  if (n <= 0) return;
  const tally = read();
  write({ ...tally, changed: tally.changed + n, since: tally.since ?? Date.now() });
  remindIfDue(busy, backUp);
}

/** Whether many words changed and a week has passed since the last reminder (else the last backup, else the first change). */
export function isDue(tally: Tally, now: number): boolean {
  if (tally.changed < REMIND_AFTER_CHANGES) return false;
  const from = tally.remindedAt ?? tally.savedAt ?? tally.since;
  return from !== undefined && now - from >= REMIND_AFTER_MS;
}

/** Show the reminder if it is due and nothing is in the way. Also called when the app starts, so that a return after days is reminded. */
export function remindIfDue(busy: () => boolean, backUp: (at?: RequestAnswerAt) => void): void {
  const tally = read();
  const now = Date.now();
  if (!backupRemind.peek() || !isDue(tally, now) || busy()) return;
  write({ ...tally, reminded: tally.changed, remindedAt: now });
  const changed = `${formatCount(tally.changed)} words changed`;
  // It waits for the next chapter end (story MA6).
  ask({
    id: 'backup',
    message: tally.savedAt !== undefined ? `${changed} since your last backup, ${daysAgoText(tally.savedAt, now)}.` : `${changed}, and you have no backup yet.`,
    label: 'Back up now',
    run: backUp,
    atRisk: true,
  });
}

/** When a copy of the words was last saved here (ms), if ever. */
export function lastCopySaved(): number | undefined {
  return read().savedAt;
}

/** A backup was made: the count starts again, and a reminder still on screen goes. */
export function backupMade(now = Date.now()): void {
  write({ changed: 0, reminded: 0, savedAt: now });
  copySavedVersion.value++;
  withdraw('backup');
}
