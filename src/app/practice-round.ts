/**
 * The one round of Practice the start page offers (walks of 21 Dec 2026, settled by reader and HCI/UX expert
 * interviews): a returning reader was never invited to practise, and a count of the whole pile made readers feel they
 * owed work (Ane, 13 Dec: no pile count on the start screen). So the start page offers one round of at most
 * ROUND_SIZE words, never the size of the pile: the words that are due, the longest waiting first; else the words
 * marked while reading and never practised, the newest first. A word answered today waits for another day, missed ones
 * too, as at the end of a session (RoundEnd.tsx): "Nothing more due today" was followed here by "Review 1 word that is
 * due". The round starts at once (practiceRound in state.ts).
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

export interface PracticeRound {
  /** 'due': words due again; 'new': words marked while reading and never practised. */
  kind: 'due' | 'new';
  /** The round's words, in the order they come. */
  words: string[];
  /** How many words of its kind are waiting: more than the round takes when over ROUND_SIZE (never shown). */
  waiting: number;
}

/** The round the start page offers in `language` now, or null with nothing to practise (or until the records are read). */
export function practiceRound(language: string, now = Date.now()): PracticeRound | null {
  // Before the records are read, every word would look never practised.
  if (!practiceLoaded.value) return null;
  const config = levels.value;
  const starts = startSteps(config, chosenStartSteps.value);
  const wordRecords = records(language);
  // Each saved word once, under the word its level belongs to, as Practice counts them (rule 8).
  const words = [
    ...new Map(
      vocabulary
        .saved(language)
        .filter((s) => isStep(starts.get(displayLevel(config, s.level))))
        .map((s) => [vocabulary.levelWord(language, s.word), s.word]),
    ).values(),
  ];
  const recordOf = (word: string) => wordRecords[vocabulary.levelWord(language, word)];
  const waiting = words.filter((word) => !answeredToday(recordOf(word), now));
  const { due, fresh } = dueParts(waiting, recordOf, now);
  if (due.length > 0) return { kind: 'due', words: due.slice(0, ROUND_SIZE), waiting: due.length };
  if (fresh.length === 0) return null;
  const markedAt = (word: string) => vocabulary.changedAt(language, vocabulary.levelWord(language, word)) ?? 0;
  const newest = [...fresh].sort((a, b) => markedAt(b) - markedAt(a));
  return { kind: 'new', words: newest.slice(0, ROUND_SIZE), waiting: fresh.length };
}

/**
 * The round's button: "Review the 11 new words from your reading" when it takes them all, "Review 20 new words from
 * your reading" when more are waiting, "Review 20 words that are due". Never the size of the pile (Ane, 13 Dec), and
 * never "the" when the round leaves words out. "Review", not "Practise": the row sits under Practice's own name (text
 * check, 21 Dec).
 */
export function roundLabel(round: PracticeRound): string {
  const n = round.words.length;
  if (round.kind === 'new') {
    if (round.waiting === 1) return 'Review the new word from your reading';
    return `Review ${round.waiting > n ? '' : 'the '}${formatCount(n)} new words from your reading`;
  }
  return `Review ${formatCount(n)} ${n === 1 ? 'word that is' : 'words that are'} due`;
}
