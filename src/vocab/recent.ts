/**
 * The Recent order of the Vocabulary tab (story VT3): words grouped under the day their level was last set, newest
 * day first and newest word first within a day. Words with no known date come last, under Earlier, in the order given.
 */
import { dayOf } from '../diary/sittings';

/** One day of the Recent order: `day` is the local day ("2026-12-04"), or null for the words with no date. */
export interface DayPart<T> {
  day: string | null;
  /** The newest time in the day; null for Earlier. */
  at: number | null;
  items: T[];
  /** The words with no date that were never marked (R19 Q2), listed under "Not marked yet" rather than Earlier. */
  unmarked?: boolean;
}

export function byDay<T>(items: readonly T[], dateOf: (item: T) => number | undefined): DayPart<T>[] {
  const dated: { item: T; at: number }[] = [];
  const undated: T[] = [];
  for (const item of items) {
    const at = dateOf(item);
    if (at === undefined) undated.push(item);
    else dated.push({ item, at });
  }
  dated.sort((a, b) => b.at - a.at);
  const parts: DayPart<T>[] = [];
  for (const { item, at } of dated) {
    const day = dayOf(at);
    const last = parts.at(-1);
    if (last?.day === day) last.items.push(item);
    else parts.push({ day, at, items: [item] });
  }
  if (undated.length > 0) parts.push({ day: null, at: null, items: undated });
  return parts;
}

/**
 * A day's count split by how its words got their level (R21 B, graham-21): one by one, and all at once (Mark the rest
 * known, a page turn, a backup), so "Yesterday 6, stack 74" can be checked against the Reading log's 6 words.
 */
export function countByHow<T>(items: readonly T[], atOnce: (item: T) => boolean): { oneByOne: number; atOnce: number } {
  const many = items.filter(atOnce).length;
  return { oneByOne: items.length - many, atOnce: many };
}
