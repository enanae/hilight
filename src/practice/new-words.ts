/**
 * How many new words Practice offers, decided here for Practise on Home and for the words to practise today in Practice (Ane, 26 Dec
 * 2026: "this should be a setting, like it is in anki"). A new word is one never practised (rule 9 in docs/numbers.md).
 *
 * The reader chooses how many a day, and how many due words are too many for new ones to come as well. Until 25 Dec 2026
 * new words came only when nothing was due, and after a simulated month 48 of 77 words being learned had never been
 * offered. Were they always added, a reader who marks 8 words a day would have 370 words overdue after 90 days
 * (calculated, 25 Dec 2026): so the pause.
 *
 * What the reader asks for by name is not held back: a session of a level or a list, a warm-up, and "Words not
 * practised yet", which Practice shows once nothing is due. Those words count toward the day's number too.
 */
import { startOfDay } from '../days';
import { keptSetting } from '../kept-setting';
import type { PracticeRecord } from './schedule';
import { PHRASE_PRACTICE_KEY, records } from './store';

/** New words a day; 0 is None. */
export const NEW_A_DAY = [0, 5, 10, 20] as const;
export type NewADay = (typeof NEW_A_DAY)[number];
export const NEW_A_DAY_KEY = 'hilight-new-words-a-day';

/** New words pause when more words than this are due. */
export const PAUSE_ABOVE = [20, 40, 80, 'never'] as const;
export type PauseAbove = (typeof PAUSE_ABOVE)[number];
export const PAUSE_ABOVE_KEY = 'hilight-new-words-pause-above';

const chosenAmong = <T extends string | number>(choices: readonly T[], stored: unknown): T | undefined => choices.find((choice) => String(choice) === stored);

/** A stored choice, or undefined when it is none of them. */
export const readNewADay = (stored: unknown): NewADay | undefined => chosenAmong(NEW_A_DAY, stored);
export const readPauseAbove = (stored: unknown): PauseAbove | undefined => chosenAmong(PAUSE_ABOVE, stored);

export const newADay = keptSetting<NewADay>(NEW_A_DAY_KEY, { read: (stored) => readNewADay(stored) ?? 5, write: String });
export const pauseAbove = keptSetting<PauseAbove>(PAUSE_ABOVE_KEY, { read: (stored) => readPauseAbove(stored) ?? 40, write: String });

/** How many more new words and phrases are offered in `language` today, beside `due` ones that are due. */
export function newWordsLeft(language: string, due: number, now: number): number {
  if (pauseAbove.value !== 'never' && due > pauseAbove.value) return 0;
  return Math.max(0, newADay.value - startedToday(language, now));
}

/** How many words and phrases were practised for the first time today. */
function startedToday(language: string, now: number): number {
  const today = startOfDay(now);
  const isNewToday = ({ first }: PracticeRecord) => first !== undefined && first >= today && first <= now;
  return [records(language), records(language, PHRASE_PRACTICE_KEY)].flatMap((kept) => Object.values(kept)).filter(isNewToday).length;
}

/**
 * The items of a round of `size`: due ones, then new ones. New ones are kept places for, up to half the round, so that
 * they come even when the due ones would fill it; what either kind leaves free, the other takes.
 */
export function roundOf<T>(due: readonly T[], fresh: readonly T[], size: number): { due: T[]; fresh: T[] } {
  const keptForNew = Math.min(fresh.length, Math.floor(size / 2));
  const again = due.slice(0, size - keptForNew);
  return { due: again, fresh: fresh.slice(0, size - again.length) };
}
