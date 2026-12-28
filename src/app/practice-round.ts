/**
 * The one round of Practice the start page offers (walks of 21 Dec 2026, settled by reader and HCI/UX expert
 * interviews): a returning reader was never invited to practise, and a count of the whole pile made readers feel they
 * owed work (Ane, 13 Dec: no pile count on the start screen). So the start page offers one round of at most
 * ROUND_SIZE words, never the size of the pile: the words that are due, the longest waiting first, then the words
 * marked while reading and never practised, the newest first. The round starts at once (practiceRound in state.ts).
 *
 * How many new words it takes is the reader's choice (src/practice/new-words.ts).
 */
import { displayLevel, type LevelConfig } from '../levels/config';
import { chosenStartSteps, practiceMovesLevels } from '../practice/settings';
import { newWordsLeft, roundOf } from '../practice/new-words';
import { answeredToday, dueParts, madeKnownByPractice, type PracticeRecord } from '../practice/schedule';
import { isStep, startSteps, type StartStep } from '../practice/steps';
import { practiceLoaded, records } from '../practice/store';
import type { Level } from '../types';
import { ignoredIn } from '../vocab/ignored-words';
import { vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { levels } from './state';

/** The most words a round from the start page takes. */
export const ROUND_SIZE = 20;

/**
 * Whether Practice asks a word or phrase stored at `level` when its time comes: at a level that is practised, or, with
 * "Let Practice move words between levels" on, one Practice itself made Known, which comes back at its long gaps so that
 * one forgotten can move down again. A word the reader marked Known never comes.
 */
export function comesInPractice(config: LevelConfig, starts: ReadonlyMap<Level, StartStep>, level: Level, record: PracticeRecord | undefined): boolean {
  const shown = displayLevel(config, level);
  return isStep(starts.get(shown)) || (practiceMovesLevels.value && madeKnownByPractice(shown, record));
}

/**
 * The saved words Practice asks by itself, now or on a later day, for Home and for Practice's own start: each once, under
 * the word its level belongs to, as the reader's words are counted (rule 8), so two saved forms of one word are one.
 */
export function wordsInPractice(language: string, config: LevelConfig, starts: ReadonlyMap<Level, StartStep>): string[] {
  const kept = records(language);
  const ignored = ignoredIn(language);
  const words = new Map<string, string>();
  for (const { word, level } of vocabulary.saved(language)) {
    const levelWord = vocabulary.levelWord(language, word);
    if (!ignored(word) && comesInPractice(config, starts, level, kept[levelWord])) words.set(levelWord, word);
  }
  return [...words.values()];
}

/**
 * The words that wait to be practised in `language`: those due again, the longest waiting first, and those never
 * practised, the newest first. None until the records are read, when every word would look never practised.
 */
export function waitingWords(language: string, now = Date.now()): { due: string[]; fresh: string[] } {
  if (!practiceLoaded.value) return { due: [], fresh: [] };
  const config = levels.value;
  const starts = startSteps(config, chosenStartSteps.value);
  const wordRecords = records(language);
  const recordOf = (word: string) => wordRecords[vocabulary.levelWord(language, word)];
  // A word missed today waits for another day: Practice has just ended with "Done for today" (practice-today.ts).
  const notToday = wordsInPractice(language, config, starts).filter((word) => !answeredToday(recordOf(word), now));
  const { due, fresh } = dueParts(notToday, recordOf, now);
  const markedAt = (word: string) => vocabulary.changedAt(language, vocabulary.levelWord(language, word)) ?? 0;
  return { due, fresh: [...fresh].sort((a, b) => markedAt(b) - markedAt(a)) };
}

/** The words of the round the start page offers in `language` now, in the order they come; none with nothing more for today. */
export function practiceRound(language: string, now = Date.now()): string[] {
  const { due, fresh } = waitingWords(language, now);
  const round = roundOf(due, fresh.slice(0, newWordsLeft(language, due.length, now)), ROUND_SIZE);
  return [...round.due, ...round.fresh];
}

/**
 * "Practise 20 words", on Home, over Vocabulary's list and at a chapter's end: how many come, never the size of the
 * pile (Ane, 13 Dec) nor which of them are new. Until 28 Dec 2026 Home said "Review 15 words that are due and 5 new
 * words"; 7 of 12 simulated readers chose this. `more`: once some were practised that day, since the same sentence as
 * before was taken for the same words again.
 */
export function practiseLabel(count: number, what: 'words' | 'phrases' = 'words', more = false): string {
  return `Practise ${formatCount(count)} ${more ? 'more ' : ''}${count === 1 ? what.slice(0, -1) : what}`;
}
