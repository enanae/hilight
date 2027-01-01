/**
 * A reminder to back up, one rule: once a week, when many words, phrases and notes changed since the last backup. It is
 * the same rule the start page's Backups line follows, and it comes at a chapter's end (it waits in the requests queue), never while a
 * dialog is open or during the word-by-word mode. Safari, in a browser tab, may delete a site's data after seven days
 * without a visit: the weekly rule covers that too. A finished backup starts the count again. The reader can turn the
 * reminder off in Settings. The counts are in backup-tally.ts.
 *
 * The week starts again only once the reader has answered the reminder or put it away, never when it was merely asked
 * for: a reminder that a reload took away before it was answered (Reload to update) comes again.
 */
import {
  countsOf,
  countsText,
  listedKey,
  listedParts,
  MOST_LISTED,
  NONE,
  readTally,
  total,
  writeTally,
  type SavedKind,
  type Stamp,
  type Tally,
} from './backup-tally';
import { backupNotes, backupRemind } from './backup-settings';
import { daysAgoText } from './days-ago';
import { ask, isWaiting, withdraw, type RequestAnswerAt } from './requests';

/** The least time between reminders, and since the last backup (or the first change, with none). */
export const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** How many changes count as many. */
export const REMIND_AFTER_CHANGES = 20;
/**
 * Count `n` changed words whose level before is not known, then show the reminder if it is due and `busy()`
 *  (a dialog open, the word-by-word mode on) is false. `backUp` starts the download.
 */
export function countChanges(n: number, busy: () => boolean, backUp: (at?: RequestAnswerAt) => void): void {
  if (n <= 0) return;
  const tally = readTally();
  writeTally({ ...tally, changed: { ...tally.changed, words: tally.changed.words + n }, since: tally.since ?? Date.now() });
  remindIfDue(busy, backUp);
}

/** A word, phrase or note before and after a change. */
export interface SavedChange {
  key: string;
  /** Before the change; absent when not known. */
  before?: Stamp;
  after: Stamp;
}

/**
 * Count changed words, phrases or notes of a language against what the last backup holds: one joins the count with its
 * stamp before its first change since the backup, and leaves it when a change puts back exactly that stamp (an undo does).
 */
export function countSaved(kind: SavedKind, language: string, changes: readonly SavedChange[]): void {
  if (changes.length === 0) return;
  const tally = readTally();
  const words = { ...tally.words };
  const changed = { ...tally.changed };
  let listedCount = Object.keys(words).length;
  for (const { key: saved, before, after } of changes) {
    const key = listedKey(kind, language, saved);
    const listed = key in words;
    const was = listed ? words[key]! : (before ?? null);
    if (was !== null && was[0] === after[0] && was[1] === after[1]) {
      if (listed) listedCount--;
      delete words[key];
    } else if (listed) continue;
    else if (listedCount < MOST_LISTED) {
      words[key] = was;
      listedCount++;
    } else changed[kind]++;
  }
  const nothing = Object.keys(words).length === 0 && total(changed) === 0;
  writeTally({ ...tally, changed, words, since: nothing ? undefined : (tally.since ?? Date.now()) });
}

/**
 * Once on each device: the phrases and notes saved after the last backup (or all of them, with none) by a version that
 * counted only words. `savedAfter` gives them.
 */
export async function countEarlier(savedAfter: (time: number) => Promise<readonly { kind: SavedKind; language: string; change: SavedChange }[]>): Promise<void> {
  if (readTally().everyKind) return;
  const earlier = await savedAfter(readTally().savedAt ?? 0);
  // A backup made meanwhile holds them.
  if (readTally().everyKind) return;
  for (const { kind, language, change } of earlier) countSaved(kind, language, [change]);
  writeTally({ ...readTally(), everyKind: true });
}

/** Whether much changed and a week has passed since the last reminder was answered (else the last backup, else the first change). */
export function isDue(tally: Pick<Tally, 'changed' | 'words' | 'answeredAt' | 'savedAt' | 'since'>, now: number): boolean {
  const from = tally.answeredAt ?? tally.savedAt ?? tally.since;
  return from !== undefined && now - from >= REMIND_AFTER_MS && total(countsOf(tally)) >= REMIND_AFTER_CHANGES;
}

/** Show the reminder if it is due and nothing is in the way. Also called when the app starts, so that a return after days is reminded. */
export function remindIfDue(busy: () => boolean, backUp: (at?: RequestAnswerAt) => void): void {
  const tally = readTally();
  const now = Date.now();
  // Asked already: it waits as it is, and a card showing it stays (a new count would replace it under the reader's eyes).
  if (!backupRemind.peek() || isWaiting('backup') || !isDue(tally, now) || busy()) return;
  const changed = `${countsText(countsOf(tally))} have changed`;
  // It waits for the next chapter end. Until it is answered or put away nothing is written, so a reload before then
  // (Reload to update) asks again at the next start.
  ask({
    id: 'backup',
    message: tally.savedAt !== undefined ? `${changed} since your last backup, ${daysAgoText(tally.savedAt, now)}.` : `${changed}, and you have no backup yet.`,
    label: 'Back up now',
    run: (at) => {
      answered();
      backUp(at);
    },
    dismissed: answered,
    atRisk: true,
  });
}

/** The reader answered the reminder or put it away: the next comes a week from now. */
function answered(): void {
  const tally = readTally();
  writeTally({ ...tally, answeredAt: Date.now() });
}

/** A backup was made: the count starts again, and a reminder still on screen goes. */
export function backupMade(now = Date.now()): void {
  // Notes left out of the backup are still in none.
  const left = backupNotes.peek() ? [] : Object.entries(readTally().words).filter(([key]) => listedParts(key).kind === 'notes');
  writeTally({ changed: { ...NONE }, words: Object.fromEntries(left), savedAt: now, everyKind: true });
  withdraw('backup');
}
