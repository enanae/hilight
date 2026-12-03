/**
 * A reminder to back up: once 200 words have been saved or changed since the
 * last backup (or since first use), one toast with a "Back up" button. It
 * comes at most once per 200 changes, never while a dialog is open or during
 * the word-by-word mode (it waits until both are over), and a finished backup starts the
 * count again. The count is kept in localStorage, so it survives reloads.
 */
import { readStored, writeStored } from '../storage';
import { actionToast, type ActionToast } from './state';

export const BACKUP_REMINDER_KEY = 'hilight-backup-reminder';
/** Changes between reminders. */
export const REMIND_EVERY = 200;

interface Tally {
  /** Words saved or changed since the last backup. */
  changed: number;
  /** `changed` when the reminder was last shown. */
  reminded: number;
}

function read(): Tally {
  try {
    const parsed = JSON.parse(readStored(BACKUP_REMINDER_KEY) ?? 'null') as Partial<Tally> | null;
    const changed = Number.isSafeInteger(parsed?.changed) && parsed!.changed! >= 0 ? parsed!.changed! : 0;
    const reminded = Number.isSafeInteger(parsed?.reminded) && parsed!.reminded! >= 0 ? Math.min(parsed!.reminded!, changed) : 0;
    return { changed, reminded };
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

/** The toast on screen, so that a backup can take it away. */
let shown: ActionToast | null = null;

/**
 * Count `n` changed words, then show the reminder if it is due and `busy()`
 *  (a dialog open, the word-by-word mode on) is false. `backUp` starts the download.
 */
export function countChanges(n: number, busy: () => boolean, backUp: () => void): void {
  if (n <= 0) return;
  const tally = read();
  write({ ...tally, changed: tally.changed + n });
  remindIfDue(busy, backUp);
}

/** Show the reminder if 200 changes have passed since the last one and nothing is in the way. */
export function remindIfDue(busy: () => boolean, backUp: () => void): void {
  const tally = read();
  if (tally.changed - tally.reminded < REMIND_EVERY || busy()) return;
  // The one slot for a message with a button may hold a more urgent one (words that could not be saved).
  if (actionToast.value !== null) return;
  write({ ...tally, reminded: tally.changed });
  // Placeholder text, for the writer's review.
  shown = {
    // Also how words move to another device (story Q8).
    message: `${tally.changed} words changed since your last backup. Back up, or move to another device.`,
    label: 'Back up',
    run: backUp,
  };
  actionToast.value = shown;
}

/** A backup was made: the count starts again, and a reminder still on screen goes. */
export function backupMade(): void {
  write({ changed: 0, reminded: 0 });
  if (shown !== null && actionToast.value === shown) actionToast.value = null;
  shown = null;
}
