/**
 * A reminder to back up: one toast with a "Back up" button, once 200 words
 * have been saved or changed since the last backup (or since first use), or
 * once 10 or more changed words have waited three days for one. Safari, in a
 * browser tab, may delete a site's data after seven days without a visit, so
 * a reader who saves a few words and then stays away is reminded before that.
 * It comes at most once per 200 changes or three days, never while a dialog
 * is open or during the word-by-word mode (it waits until both are over), and
 * a finished backup starts both counts again. The counts are kept in
 * localStorage, so they survive reloads.
 */
import { readStored, writeStored } from '../storage';
import { signal } from '@preact/signals';
import { ask, withdraw } from './requests';

/** Bumped when a copy is saved, for the places that say when the last one was. */
export const copySavedVersion = signal(0);

export const BACKUP_REMINDER_KEY = 'hilight-backup-reminder';
/** Changes between reminders. */
export const REMIND_EVERY = 200;
/** How long changed words wait for a backup before the reminder comes, and the least time between two such reminders. */
export const REMIND_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
/** The fewest changed words that are reminded of after REMIND_AFTER_MS. */
export const REMIND_AFTER_CHANGES = 10;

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
export function countChanges(n: number, busy: () => boolean, backUp: () => void): void {
  if (n <= 0) return;
  const tally = read();
  write({ ...tally, changed: tally.changed + n, since: tally.since ?? Date.now() });
  remindIfDue(busy, backUp);
}

/** Whether 200 changes have passed since the last reminder, or changed words have waited long enough for a backup. */
function isDue(tally: Tally, now: number): boolean {
  if (tally.changed - tally.reminded >= REMIND_EVERY) return true;
  const waited = tally.since !== undefined && now - tally.since >= REMIND_AFTER_MS;
  const remindedLately = tally.remindedAt !== undefined && now - tally.remindedAt < REMIND_AFTER_MS;
  return tally.changed >= REMIND_AFTER_CHANGES && waited && !remindedLately;
}

/** Show the reminder if it is due and nothing is in the way. Also called when the app starts, so that a return after days is reminded. */
export function remindIfDue(busy: () => boolean, backUp: () => void): void {
  const tally = read();
  const now = Date.now();
  if (!isDue(tally, now) || busy()) return;
  write({ ...tally, reminded: tally.changed, remindedAt: now });
  // Placeholder text, for the writer's review. It waits for the next chapter end (story MA6).
  ask({
    id: 'backup',
    // Also how words move to another device (story Q8).
    message: `${tally.changed} words changed since your last backup. Back up, or move to another device.`,
    label: 'Back up',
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
