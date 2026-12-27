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
import { vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { levels } from './state';

/** The most words a round from the start page takes. */
export const ROUND_SIZE = 20;

export interface PracticeRound {
  /** The round's words, in the order they come: those due again, then those marked while reading and never practised. */
  words: string[];
  /** How many of the round's words are due again. */
  due: number;
  /** How many words wait to be practised, the round's among them (never shown). */
  waiting: number;
}

/**
 * Whether Practice asks a word or phrase stored at `level` when its time comes: at a level that is practised, or, with
 * "Let Practice move words between levels" on, one Practice itself made Known, which comes back at its long gaps so that
 * one forgotten can move down again. A word the reader marked Known never comes.
 */
export function comesInPractice(config: LevelConfig, starts: ReadonlyMap<Level, StartStep>, level: Level, record: PracticeRecord | undefined): boolean {
  const shown = displayLevel(config, level);
  return isStep(starts.get(shown)) || (practiceMovesLevels.value && madeKnownByPractice(shown, record));
}

/** The round the start page offers in `language` now, or null with nothing more for today (or until the records are read). */
export function practiceRound(language: string, now = Date.now()): PracticeRound | null {
  // Before the records are read, every word would look never practised.
  if (!practiceLoaded.value) return null;
  const config = levels.value;
  const starts = startSteps(config, chosenStartSteps.value);
  const wordRecords = records(language);
  const recordOf = (word: string) => wordRecords[vocabulary.levelWord(language, word)];
  // Each saved word once, under the word its level belongs to, as Practice counts them (rule 8).
  const saved = [
    ...new Map(
      vocabulary
        .saved(language)
        .filter((s) => comesInPractice(config, starts, s.level, recordOf(s.word)))
        .map((s) => [vocabulary.levelWord(language, s.word), s.word]),
    ).values(),
  ];
  // A word missed today waits for another day: Practice has just ended with "Done for today" (practice-today.ts).
  const notToday = saved.filter((word) => !answeredToday(recordOf(word), now));
  const { due, fresh } = dueParts(notToday, recordOf, now);
  const markedAt = (word: string) => vocabulary.changedAt(language, vocabulary.levelWord(language, word)) ?? 0;
  const newest = [...fresh].sort((a, b) => markedAt(b) - markedAt(a));
  const round = roundOf(due, newest.slice(0, newWordsLeft(language, due.length, now)), ROUND_SIZE);
  const words = [...round.due, ...round.fresh];
  return words.length > 0 ? { words, due: round.due.length, waiting: due.length + fresh.length } : null;
}

/**
 * The round's button: "Review the 11 new words from your reading" when it takes them all, "Review 20 new words from
 * your reading" when more are waiting, "Review 20 words that are due", "Review 15 words that are due and 5 new words".
 * Never the size of the pile (Ane, 13 Dec), and never "the" when the round leaves words out. "Review", not "Practise":
 * the row sits under Practice's own name (text check, 21 Dec). After practising that day, "Review 20 other words": the
 * same sentence as before the round was taken for the same words again (simulated readers, 27 Dec 2026).
 */
export function roundLabel({ words, due, waiting }: PracticeRound, practisedToday = false): string {
  if (practisedToday) return `Review ${formatCount(words.length)} other ${words.length === 1 ? 'word' : 'words'}`;
  const fresh = words.length - due;
  if (due === 0) {
    if (waiting === 1) return 'Review the new word from your reading';
    return `Review ${waiting > fresh ? '' : 'the '}${newWords(fresh)} from your reading`;
  }
  const dueWords = `${formatCount(due)} ${due === 1 ? 'word that is' : 'words that are'} due`;
  return `Review ${dueWords}${fresh === 0 ? '' : ` and ${newWords(fresh)}`}`;
}

function newWords(count: number): string {
  return `${formatCount(count)} new ${count === 1 ? 'word' : 'words'}`;
}
