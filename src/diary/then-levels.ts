/**
 * What the reader knew of a book's words when they first opened it (story PG7), rebuilt from the diary: a word's level
 * then is the level it had before its first change in a sitting since that opening (`from`); a word never changed
 * since keeps today's level. Bulk marks ("Mark the rest known") count as changes: a word they marked had no level
 * before, unless a sitting noted another. Also how many days the book was read on, and between which dates.
 */
import { UNKNOWN, type Level } from '../types';
import { dayOf } from '../days';
import { type Sitting } from './sittings';

/** Each word's level at the first opening, for the words asked; `today` gives the level of a word never changed since. */
export function levelsThen(all: readonly Sitting[], language: string, since: number, words: Iterable<string>, today: (word: string) => Level): Map<string, Level> {
  const firstFrom = new Map<string, Level>();
  const later = all.filter((s) => s.language === language && s.end >= since).sort((a, b) => a.start - b.start);
  for (const sitting of later) {
    for (const w of sitting.words) if (w.from !== undefined && !firstFrom.has(w.word)) firstFrom.set(w.word, w.from);
    for (const mark of sitting.bulk ?? []) for (const word of mark.words) if (!firstFrom.has(word)) firstFrom.set(word, UNKNOWN);
  }
  const then = new Map<string, Level>();
  for (const word of words) then.set(word, firstFrom.get(word) ?? today(word));
  return then;
}

/** The days a book was read on and the first and last of them, from its sittings; null with none. */
export function daysRead(all: readonly Sitting[], language: string, book: string): { days: number; first: number; last: number } | null {
  const mine = all.filter((s) => s.language === language && s.book === book);
  if (mine.length === 0) return null;
  const days = new Set(mine.map((s) => dayOf(s.start)));
  return { days: days.size, first: Math.min(...mine.map((s) => s.start)), last: Math.max(...mine.map((s) => s.end)) };
}

/** "4 September", with the year when it is not the year of `now`. */
export function dateSaid(at: number, now = Date.now()): string {
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(!sameYear && { year: 'numeric' }) });
}

/** "You read it on 14 days, between 4 September and 2 December." or "You read it on one day, 4 September." */
export function daysReadSaid(read: { days: number; first: number; last: number }, now = Date.now()): string {
  const first = dateSaid(read.first, now);
  const last = dateSaid(read.last, now);
  if (read.days === 1 || first === last) return `You read it on one day, ${first}.`;
  return `You read it on ${read.days} days, between ${first} and ${last}.`;
}
