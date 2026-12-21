/**
 * The one round of Practice the start page offers (walks of 21 Dec 2026, settled by reader and HCI/UX expert
 * interviews): a returning reader was never invited to practise, and a count of the whole pile made readers feel they
 * owed work (Ane, 13 Dec: no pile count on the start screen). So the start page offers one round of at most
 * ROUND_SIZE words, never the size of the pile: the words that are due, the longest waiting first; else the words
 * marked while reading and never practised, the newest first. The round starts at once (practiceRound in state.ts).
 */
import { displayLevel } from '../levels/config';
import { chosenStartSteps } from '../practice/settings';
import { dueParts } from '../practice/schedule';
import { isStep, startSteps } from '../practice/steps';
import { records } from '../practice/store';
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
  /** Whether the round takes every word of its kind (then "the 11 new words", else "20 new words"). */
  all: boolean;
}

/** The round the start page offers in `language` now, or null with nothing to practise. */
export function practiceRound(language: string, now = Date.now()): PracticeRound | null {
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
  const { due, fresh } = dueParts(words, (word) => wordRecords[vocabulary.levelWord(language, word)], now);
  if (due.length > 0) return { kind: 'due', words: due.slice(0, ROUND_SIZE), all: due.length <= ROUND_SIZE };
  if (fresh.length === 0) return null;
  const markedAt = (word: string) => vocabulary.changedAt(language, vocabulary.levelWord(language, word)) ?? 0;
  const newest = [...fresh].sort((a, b) => markedAt(b) - markedAt(a));
  return { kind: 'new', words: newest.slice(0, ROUND_SIZE), all: fresh.length <= ROUND_SIZE };
}

/** The round's button: "Practise the 11 new words from your reading", "Practise 20 words that are due". */
export function roundLabel(round: PracticeRound): string {
  const n = round.words.length;
  const count = `${round.all && n > 1 ? 'the ' : ''}${formatCount(n)}`;
  if (round.kind === 'new') return `Practise ${count} new ${n === 1 ? 'word' : 'words'} from your reading`;
  return `Practise ${count} ${n === 1 ? 'word that is' : 'words that are'} due`;
}
