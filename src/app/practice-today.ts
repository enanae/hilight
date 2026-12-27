/**
 * How far the reader is with Practice today, decided once for the end of Practice, for Practice when it is opened again
 * and for Home (27 Dec 2026: simulated readers could not tell whether they were done). `done` is said with a tick, so it
 * is true only when something was practised today and nothing waits: readers called a tick beside waiting words false.
 */
import { phraseStore } from '../phrases/store';
import { newWordsLeft } from '../practice/new-words';
import { answeredToday, dueParts } from '../practice/schedule';
import { chosenStartSteps, practicePhrases } from '../practice/settings';
import { startSteps } from '../practice/steps';
import { PHRASE_PRACTICE_KEY, records } from '../practice/store';
import { vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { comesInPractice, practiceRound, type PracticeRound } from './practice-round';
import { levels } from './state';

export interface PracticeToday {
  /** How many words and how many phrases were practised today. */
  words: number;
  phrases: number;
  /** The words that Home and the next round offer, or null with none left for today. */
  round: PracticeRound | null;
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
  return { words, phrases, round, done: anySaved && words + phrases > 0 && round === null && !phraseWaits(language, now) };
}

/** Whether a saved phrase is due today, or a new one may still come today. */
function phraseWaits(language: string, now: number): boolean {
  if (practicePhrases.value === 'off') return false;
  const config = levels.value;
  const starts = startSteps(config, chosenStartSteps.value);
  const kept = records(language, PHRASE_PRACTICE_KEY);
  const waiting = phraseStore.list(language).filter(({ id, level }) => comesInPractice(config, starts, level, kept[id]) && !answeredToday(kept[id], now));
  const { due, fresh } = dueParts(waiting, ({ id }) => kept[id], now);
  return due.length > 0 || (fresh.length > 0 && newWordsLeft(language, due.length, now) > 0);
}

/** "3 words", "2 phrases" or "3 words and 2 phrases"; "0 words" with neither. */
export function wordsAndPhrases(words: number, phrases: number): string {
  const count = (n: number, one: string) => `${formatCount(n)} ${n === 1 ? one : `${one}s`}`;
  const parts: string[] = [];
  if (words > 0 || phrases === 0) parts.push(count(words, 'word'));
  if (phrases > 0) parts.push(count(phrases, 'phrase'));
  return parts.join(' and ');
}
