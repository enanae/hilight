/**
 * The words fetch-ahead asked the dictionary for and found no entry for,
 * kept on this device so that fetch-ahead does not ask for them again at
 * every start (names, numbers and spellings Wiktionary does not have come
 * back on every page of a book). Wiktionary grows, so a miss is forgotten
 * after FORGET_AFTER_MS and the word may be asked for once more. A lookup the
 * reader asks for is never held back by this list. Safety epic, story S16.
 *
 * Storage: one localStorage key, { [language + "\n" + word]: time of the miss }.
 */
import { readStored, writeStored } from '../storage';

export const MISSED_WORDS_KEY = 'hilight-fetch-ahead-missed';
export const FORGET_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
/** The most misses kept; the oldest go first. */
export const MISSED_MAX = 3000;

type Misses = Record<string, number>;

function read(): Misses {
  try {
    const value = JSON.parse(readStored(MISSED_WORDS_KEY) ?? '{}') as unknown;
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Misses) : {};
  } catch {
    return {};
  }
}

let misses: Misses | null = null;
const stored = (): Misses => (misses ??= read());

/** Whether fetch-ahead found no entry for this key within the last FORGET_AFTER_MS. */
export function missedLately(key: string, now: number = Date.now()): boolean {
  const at = stored()[key];
  return typeof at === 'number' && now - at < FORGET_AFTER_MS;
}

/** Note that the dictionary has no entry for this key; past `max` misses, the forgotten and then the oldest go. */
export function rememberMissed(key: string, now: number = Date.now(), max: number = MISSED_MAX): void {
  const all = stored();
  delete all[key];
  all[key] = now;
  const keys = Object.keys(all);
  if (keys.length > max) {
    const newestFirst = Object.entries(all)
      .filter(([, at]) => typeof at === 'number' && now - at < FORGET_AFTER_MS)
      .sort((a, b) => b[1] - a[1]);
    misses = Object.fromEntries(newestFirst.slice(0, max));
  }
  writeStored(MISSED_WORDS_KEY, JSON.stringify(misses));
}

/** For tests: read the list from storage again. */
export function forgetMissesInMemory(): void {
  misses = null;
}
