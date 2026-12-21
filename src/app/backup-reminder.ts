/**
 * A reminder to back up (story KW14), one rule: once a week, when many words changed since the last backup. It is
 * the same rule the start page's Backups line follows, and it comes at a chapter's end (it waits in the requests
 * queue, story MA6), never while a dialog is open or during the word-by-word mode. Safari, in a browser tab, may
 * delete a site's data after seven days without a visit: the weekly rule covers that too. A finished backup starts
 * the count again. The reader can turn the reminder off in Settings (KW15). The counts are kept in localStorage, so
 * they survive reloads.
 *
 * The week starts again only once the reader has answered the reminder or put it away, never when it was merely asked
 * for: a reminder that a reload took away before it was answered (Reload to update, R22 ruth-3) comes again.
 */
import { readStored, writeStored } from '../storage';
import { signal } from '@preact/signals';
import { ask, isWaiting, withdraw, type RequestAnswerAt } from './requests';
import { backupRemind } from './backup-settings';
import { formatCount } from './format';
import { daysAgoText } from './days-ago';

export { daysAgoText };


/** Bumped when a copy is saved, for the places that say when the last one was. */
export const copySavedVersion = signal(0);

export const BACKUP_REMINDER_KEY = 'hilight-backup-reminder';
/** The least time between reminders, and since the last backup (or the first change, with none). */
export const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** How many changed words count as many. */
export const REMIND_AFTER_CHANGES = 20;
/**
 * The most words listed with their level before (see Tally.words); words changed after that are counted only. The
 * list is kept in localStorage, which holds about 5 MB for the whole site: adding a backup of 200,000 words listed
 * them all (4 MB), so every setting written after it failed with "This device is full", and each level set wrote the
 * 4 MB again (20 Dec 2026). Past this many, the reminder is long due and an undo matters little to the count.
 */
export const MOST_LISTED = 1_000;

/** A word's level and the date it was set (0: none), as the last backup holds it; null: not known. */
type Was = [level: number, changed: number] | null;

interface Tally {
  /** Words counted without knowing what they were before (kept from before the words were listed, see `words`). */
  changed: number;
  /**
   * Each word ("language\nword") whose level or date changed since the last backup, with its level and date then.
   * A word put back as it was (an undo, R22 stefan-2) leaves the list, so Replace and its Undo leave the count where it
   * was, and a word changed twice counts once.
   */
  words: Record<string, Was>;
  /** The count when the reminder was last answered or put away. */
  reminded: number;
  /** When the first of the counted words was changed (ms since 1970), if any is. */
  since?: number;
  /**
   * When the reader last answered the reminder or put it away. Builds before 9 Dec kept `remindedAt`, set as the
   * reminder was shown, even when a newer message took its place at once (R22 ruth-3): it is not read.
   */
  answeredAt?: number;
  /** When a copy was last saved here (story KW5). */
  savedAt?: number;
}

const count = (value: unknown): number => (Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0);
const time = (value: unknown): number | undefined => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : undefined);

function cleanWords(value: unknown): Record<string, Was> {
  const words: Record<string, Was> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return words;
  for (const [key, was] of Object.entries(value as Record<string, unknown>)) {
    if (was === null) words[key] = null;
    else if (Array.isArray(was) && was.length === 2 && Number.isSafeInteger(was[0]) && Number.isSafeInteger(was[1])) words[key] = [was[0] as number, was[1] as number];
  }
  return words;
}

/** The words counted: those changed without a level before, and those listed. */
const total = (tally: Pick<Tally, 'changed' | 'words'>): number => tally.changed + Object.keys(tally.words).length;

/**
 * The tally as last read, kept with the stored text it came from. A well-used reader's tally lists thousands of words,
 * and each level set reads it several times (the count, the reminder, the line in Vocabulary): it is parsed again only
 * when the stored text changed. Nothing changes a tally read; a change is written as a new one.
 */
let lastRead: { text: string | null; tally: Tally } | null = null;

function read(): Tally {
  const text = readStored(BACKUP_REMINDER_KEY);
  if (lastRead?.text !== text) lastRead = { text, tally: parse(text) };
  return lastRead.tally;
}

function parse(text: string | null): Tally {
  try {
    const parsed = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    const listed = cleanWords(parsed?.words);
    const keys = Object.keys(listed);
    const words = keys.length > MOST_LISTED ? Object.fromEntries(keys.slice(0, MOST_LISTED).map((key) => [key, listed[key]!])) : listed;
    const changed = count(parsed?.changed) + Math.max(0, keys.length - MOST_LISTED);
    return {
      changed,
      words,
      reminded: Math.min(count(parsed?.reminded), total({ changed, words })),
      since: time(parsed?.since),
      answeredAt: time(parsed?.answeredAt),
      savedAt: time(parsed?.savedAt),
    };
  } catch {
    return { changed: 0, words: {}, reminded: 0 };
  }
}

function write(tally: Tally): void {
  writeStored(BACKUP_REMINDER_KEY, JSON.stringify(tally));
}

/** Words whose level differs from the last backup, or that the reader changed after it. */
export function changesSinceBackup(): number {
  return total(read());
}

/**
 * Count `n` changed words whose level before is not known, then show the reminder if it is due and `busy()`
 *  (a dialog open, the word-by-word mode on) is false. `backUp` starts the download.
 */
export function countChanges(n: number, busy: () => boolean, backUp: (at?: RequestAnswerAt) => void): void {
  if (n <= 0) return;
  const tally = read();
  write({ ...tally, changed: tally.changed + n, since: tally.since ?? Date.now() });
  remindIfDue(busy, backUp);
}

/** A word's level and date (0: none) before and after a change. */
export interface WordChanged {
  word: string;
  /** Before the change; absent when not known. */
  before?: { level: number; changed?: number };
  after: { level: number; changed?: number };
}

/**
 * Count changed words of a language against what the last backup holds: a word joins the count with its level and
 * date before its first change since the backup, and leaves it when a change puts back exactly that level and date
 * (an undo does). Then the reminder, as countChanges.
 */
export function countWordChanges(language: string, changes: readonly WordChanged[], busy: () => boolean, backUp: (at?: RequestAnswerAt) => void): void {
  if (changes.length === 0) return;
  const tally = read();
  const words = { ...tally.words };
  let listedCount = Object.keys(words).length;
  let unlisted = 0;
  const stamp = (state: { level: number; changed?: number }): [number, number] => [state.level, state.level === 0 ? 0 : (state.changed ?? 0)];
  for (const { word, before, after } of changes) {
    const key = `${language}\n${word}`;
    const was = key in words ? words[key]! : before ? stamp(before) : null;
    const now = stamp(after);
    if (was !== null && was[0] === now[0] && was[1] === now[1]) {
      if (key in words) listedCount--;
      delete words[key];
    } else if (key in words) words[key] = was;
    else if (listedCount < MOST_LISTED) {
      words[key] = was;
      listedCount++;
    } else unlisted++;
  }
  const changed = tally.changed + unlisted;
  const counted = total({ changed, words });
  write({ ...tally, changed, words, since: counted === 0 ? undefined : (tally.since ?? Date.now()) });
  remindIfDue(busy, backUp);
}

/** Whether many words changed and a week has passed since the last reminder was answered (else the last backup, else the first change). */
export function isDue(tally: Pick<Tally, 'changed' | 'words' | 'answeredAt' | 'savedAt' | 'since'>, now: number): boolean {
  if (total(tally) < REMIND_AFTER_CHANGES) return false;
  const from = tally.answeredAt ?? tally.savedAt ?? tally.since;
  return from !== undefined && now - from >= REMIND_AFTER_MS;
}

/** Show the reminder if it is due and nothing is in the way. Also called when the app starts, so that a return after days is reminded. */
export function remindIfDue(busy: () => boolean, backUp: (at?: RequestAnswerAt) => void): void {
  const tally = read();
  const now = Date.now();
  // Asked already: it waits as it is, and a card showing it stays (a new count would replace it under the reader's eyes).
  if (!backupRemind.peek() || isWaiting('backup') || !isDue(tally, now) || busy()) return;
  const changed = `${formatCount(total(tally))} words changed`;
  // It waits for the next chapter end (story MA6). Until it is answered or put away nothing is written, so a reload
  // before then (Reload to update) asks again at the next start.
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
  const tally = read();
  write({ ...tally, reminded: total(tally), answeredAt: Date.now() });
}

/** When a copy of the words was last saved here (ms), if ever. */
export function lastCopySaved(): number | undefined {
  return read().savedAt;
}

/** A backup was made: the count starts again, and a reminder still on screen goes. */
export function backupMade(now = Date.now()): void {
  write({ changed: 0, words: {}, reminded: 0, savedAt: now });
  copySavedVersion.value++;
  withdraw('backup');
}
