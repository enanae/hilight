/**
 * The one round of Practice the start page offers (walks of 21 Dec 2026, settled by reader and HCI/UX expert
 * interviews): a returning reader was never invited to practise, and a count of the whole pile made readers feel they
 * owed work (Ane, 13 Dec: no pile count on the start screen). So the start page offers one round of at most
 * ROUND_SIZE words, never the size of the pile: the words that are due, the longest waiting first, then the words
 * marked while reading and never practised, the newest first. The round starts at once (practiceRound in state.ts).
 *
 * Some places are kept for new words (placesForNew). Until 25 Dec 2026 new words came only when nothing was due, and
 * after a simulated month 48 of 77 words being learned had never been offered.
 */
import { displayLevel } from '../levels/config';
import { chosenStartSteps } from '../practice/settings';
import { answeredToday, dueParts } from '../practice/schedule';
import { isStep, startSteps } from '../practice/steps';
import { practiceLoaded, records } from '../practice/store';
import { vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { levels } from './state';

/** The most words a round from the start page takes. */
export const ROUND_SIZE = 20;

/** The places of a round kept for new words, however many are due. */
const KEPT_FOR_NEW = 5;
/**
 * With more words due than two rounds take, new words get only the places the due ones leave: were the places always
 * kept, a reader who marks 8 words a day would have 370 words overdue after 90 days (calculated, 25 Dec 2026).
 */
const MANY_DUE = 2 * ROUND_SIZE;

export interface PracticeRound {
  /** The round's words, in the order they come: those due again, then those marked while reading and never practised. */
  words: string[];
  /** How many of the round's words are due again. */
  due: number;
  /** How many words wait to be practised, the round's among them (never shown). */
  waiting: number;
  /** Whether each new word in the round has the date it was marked on: words imported from Anki have none. */
  fromReading: boolean;
}

/** The round the start page offers in `language` now, or null with nothing to practise (or until the records are read). */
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
  const again = due.slice(0, ROUND_SIZE - placesForNew(due.length, fresh.length));
  const added = newest.slice(0, ROUND_SIZE - again.length);
  const words = [...again, ...added];
  return words.length > 0 ? { words, due: again.length, waiting: due.length + fresh.length, fromReading: added.every((word) => markedAt(word) > 0) } : null;
}

/** How many of the round's places are kept for new words, with this many words due and this many new. */
function placesForNew(due: number, fresh: number): number {
  return due > MANY_DUE ? 0 : Math.min(KEPT_FOR_NEW, fresh);
}

/**
 * The round's button: "Review the 11 new words from your reading" when it takes them all, "Review 20 new words from
 * your reading" when more are waiting, "Review 20 words that are due", "Review 15 words that are due and 5 new words".
 * "From your reading" is left out when words imported from Anki are among them.
 * Never the size of the pile (Ane, 13 Dec), and never "the" when the round leaves words out. "Review", not "Practise":
 * the row sits under Practice's own name (text check, 21 Dec).
 */
export function roundLabel({ words, due, waiting, fromReading }: PracticeRound): string {
  const fresh = words.length - due;
  if (due === 0) {
    const source = fromReading ? ' from your reading' : '';
    if (waiting === 1) return `Review the new word${source}`;
    return `Review ${waiting > fresh ? '' : 'the '}${newWords(fresh)}${source}`;
  }
  const dueWords = `${formatCount(due)} ${due === 1 ? 'word that is' : 'words that are'} due`;
  return `Review ${dueWords}${fresh === 0 ? '' : ` and ${newWords(fresh)}`}`;
}

function newWords(count: number): string {
  return `${formatCount(count)} new ${count === 1 ? 'word' : 'words'}`;
}
