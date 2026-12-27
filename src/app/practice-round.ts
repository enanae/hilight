/**
 * The one round of Practice the start page offers (walks of 21 Dec 2026, settled by reader and HCI/UX expert
 * interviews): a returning reader was never invited to practise, and a count of the whole pile made readers feel they
 * owed work (Ane, 13 Dec: no pile count on the start screen). So the start page offers one round of at most
 * ROUND_SIZE words, never the size of the pile: the words that are due, the longest waiting first, then the words
 * marked while reading and never practised, the newest first. The round starts at once (practiceRound in state.ts).
 *
 * How many new words it takes is the reader's choice (src/practice/new-words.ts).
 */
import { displayLevel } from '../levels/config';
import { chosenStartSteps } from '../practice/settings';
import { newWordsLeft, roundOf } from '../practice/new-words';
import { answeredToday, dueParts } from '../practice/schedule';
import { isStep, startSteps } from '../practice/steps';
import { practiceLoaded, records } from '../practice/store';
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

/** The round the start page offers in `language` now, or null with nothing more for today (or until the records are read). */
export function practiceRound(language: string, now = Date.now()): PracticeRound | null {
  // Before the records are read, every word would look never practised.
  if (!practiceLoaded.value) return null;
  const config = levels.value;
  const starts = startSteps(config, chosenStartSteps.value);
  const wordRecords = records(language);
  // Each saved word once, under the word its level belongs to, as Practice counts them (rule 8).
  const saved = [
    ...new Map(
      vocabulary
        .saved(language)
        .filter((s) => isStep(starts.get(displayLevel(config, s.level))))
        .map((s) => [vocabulary.levelWord(language, s.word), s.word]),
    ).values(),
  ];
  const recordOf = (word: string) => wordRecords[vocabulary.levelWord(language, word)];
  // A word missed today waits for another day: Practice has just ended with "Nothing more due today" (RoundEnd.tsx).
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
 * the row sits under Practice's own name (text check, 21 Dec).
 */
export function roundLabel({ words, due, waiting }: PracticeRound): string {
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
