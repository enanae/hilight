/**
 * How far the reader is with Practice today, decided once for the end of Practice, for Practice when it is opened again
 * and for Home (27 Dec 2026: simulated readers could not tell whether they were done). `done` is said with a tick, so it
 * is true only when something was practised today and nothing waits: readers called a tick beside waiting words false.
 */
import { phraseStore } from '../phrases/store';
import { startOfNextDay } from '../days';
import { answeredToday } from '../practice/schedule';
import { PHRASE_PRACTICE_KEY, records } from '../practice/store';
import { vocabulary } from '../vocab/vocabulary';
import { practiceRound, waitingItems } from './practice-round';

export interface PracticeToday {
  /** How many words and how many phrases were practised today. */
  words: number;
  phrases: number;
  /** The words and phrases that Home and the next round offer: none once nothing is left for today. */
  round: string[];
  done: boolean;
}

export const DONE_FOR_TODAY = 'Done for today';

export function practiceToday(language: string, now = Date.now()): PracticeToday {
  const practised = (kept: ReturnType<typeof records>) => Object.values(kept).filter((record) => answeredToday(record, now)).length;
  const words = practised(records(language));
  const phrases = practised(records(language, PHRASE_PRACTICE_KEY));
  const round = practiceRound(language, now);
  // With nothing saved, or before the saved words are read, there was nothing to be done with.
  const anySaved = vocabulary.saved(language).length + phraseStore.list(language).length > 0;
  return { words, phrases, round, done: anySaved && words + phrases > 0 && round.length === 0 };
}

/** How many words "Practise 5 more" takes: a short break's worth (R21 D). */
export const MORE_SIZE = 5;

/**
 * Once today is done: the words that will be offered whenever Practice is opened tomorrow, and those "Practise 5 more"
 * gives now, past the day's number of new words. Of 12 simulated readers, 11 put "Done for today" alone last: nothing
 * said that words were left (28 Dec 2026).
 */
export function afterToday(language: string, now = Date.now()): { tomorrow: string[]; more: string[] } {
  const { due, fresh } = waitingItems(language, now);
  return { tomorrow: practiceRound(language, startOfNextDay(now)), more: [...due, ...fresh].slice(0, MORE_SIZE) };
}
