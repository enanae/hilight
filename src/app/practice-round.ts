/**
 * The one round of Practice the start page offers (walks of 21 Dec 2026, settled by reader and HCI/UX expert
 * interviews): a returning reader was never invited to practise, and a count of the whole pile made readers feel they
 * owed work (Ane, 13 Dec: no pile count on the start screen). So the start page offers one round of at most
 * ROUND_SIZE words and phrases, never the size of the pile: those that are due, the longest waiting first, then those
 * marked while reading and never practised, the newest first. The round starts at once (practiceRound in state.ts).
 *
 * How many new words it takes is the reader's choice (src/practice/new-words.ts).
 */
import { displayLevel, type LevelConfig } from '../levels/config';
import { phraseStore } from '../phrases/store';
import { inTurn, phraseIdOf, phraseItem } from '../practice/items';
import { chosenStartSteps, practiceMovesLevels, practicePhrases } from '../practice/settings';
import { newWordsLeft, roundOf } from '../practice/new-words';
import { answeredToday, dueParts, madeKnownByPractice, recordIn, type PracticeRecord } from '../practice/schedule';
import { isStep, startSteps, type StartStep } from '../practice/steps';
import { PHRASE_PRACTICE_KEY, practiceLoaded, records } from '../practice/store';
import type { Level } from '../types';
import { ignoredIn } from '../vocab/ignored-words';
import { vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { levels } from './state';

/** The most words and phrases a round from the start page takes. */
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

/** The record of a word or phrase in `language`: a phrase's by its id, a word's under the word its level belongs to, as answers keep it. */
export function recordsOf(language: string): (item: string) => PracticeRecord | undefined {
  const ofWord = recordIn(records(language));
  const ofPhrase = recordIn(records(language, PHRASE_PRACTICE_KEY));
  return (item) => {
    const id = phraseIdOf(item);
    return id === null ? ofWord(vocabulary.levelWord(language, item)) : ofPhrase(id);
  };
}

/**
 * The saved words Practice asks by itself, now or on a later day: each once, under the word its level belongs to, as the
 * reader's words are counted (rule 8), so two saved forms of one word are one.
 */
function wordsInPractice(language: string, config: LevelConfig, starts: ReadonlyMap<Level, StartStep>): string[] {
  const recordOf = recordsOf(language);
  const ignored = ignoredIn(language);
  const words = new Map<string, string>();
  for (const { word, level } of vocabulary.saved(language)) {
    if (!ignored(word) && comesInPractice(config, starts, level, recordOf(word))) words.set(vocabulary.levelWord(language, word), word);
  }
  return [...words.values()];
}

/** The saved phrases Practice asks by itself, as its items, the newest first; none when the reader leaves phrases out. */
function phrasesInPractice(language: string, config: LevelConfig, starts: ReadonlyMap<Level, StartStep>): string[] {
  if (practicePhrases.value === 'off') return [];
  const recordOf = recordsOf(language);
  return phraseStore
    .list(language)
    .map(({ id, level }) => ({ item: phraseItem(id), level }))
    .filter(({ item, level }) => comesInPractice(config, starts, level, recordOf(item)))
    .map(({ item }) => item)
    .reverse();
}

/** Words in the order they were marked, the newest first. */
function newestFirst(language: string, words: readonly string[]): string[] {
  const markedAt = (word: string) => vocabulary.changedAt(language, vocabulary.levelWord(language, word)) ?? 0;
  return [...words].sort((a, b) => markedAt(b) - markedAt(a));
}

/**
 * The words and phrases that wait to be practised in `language`, in turn, for Home, for Practice's own start and for
 * "Done for today": those due again, the longest waiting first, and those never practised, the words in the order
 * `orderNew` gives them. None until the records are read, when every word would look never practised.
 *
 * Until 29 Dec 2026 Home counted words only: it said "Practise 2 words" and Practice then had 3 (4 of 4 simulated readers).
 */
export function waitingItems(language: string, now = Date.now(), orderNew = (words: readonly string[]) => newestFirst(language, words)): { due: string[]; fresh: string[] } {
  if (!practiceLoaded.value) return { due: [], fresh: [] };
  const config = levels.value;
  const starts = startSteps(config, chosenStartSteps.value);
  const recordOf = recordsOf(language);
  // A word missed today waits for another day: Practice has just ended with "Done for today" (practice-today.ts).
  const waiting = (items: string[]) => dueParts(items.filter((item) => !answeredToday(recordOf(item), now)), recordOf, now);
  const words = waiting(wordsInPractice(language, config, starts));
  const phrases = waiting(phrasesInPractice(language, config, starts));
  return { due: inTurn(words.due, phrases.due), fresh: inTurn(orderNew(words.fresh), phrases.fresh) };
}

/** The words and phrases of the round the start page offers in `language` now, in the order they come; none with nothing more for today. */
export function practiceRound(language: string, now = Date.now()): string[] {
  const { due, fresh } = waitingItems(language, now);
  const round = roundOf(due, fresh.slice(0, newWordsLeft(language, due.length, now)), ROUND_SIZE);
  return [...round.due, ...round.fresh];
}

/** "3 words", "2 phrases" or "3 words and 2 phrases"; "0 words" with neither. With `more`, "3 more words and 2 more phrases". */
export function wordsAndPhrases(words: number, phrases: number, more = false): string {
  const kinds = [{ n: words, noun: 'word' }, { n: phrases, noun: 'phrase' }].filter(({ n }) => n > 0);
  if (kinds.length === 0) return '0 words';
  return kinds.map(({ n, noun }) => `${formatCount(n)} ${more ? 'more ' : ''}${noun}${n === 1 ? '' : 's'}`).join(' and ');
}

/** As wordsAndPhrases, for Practice's items. */
export function itemsText(items: readonly string[], more = false): string {
  const phrases = items.filter((item) => phraseIdOf(item) !== null).length;
  return wordsAndPhrases(items.length - phrases, phrases, more);
}

/**
 * "Practise 20 words", "Practise 2 words and 1 phrase", on Home, over Vocabulary's list and at a chapter's end: how many
 * come, never the size of the pile (Ane, 13 Dec) nor which of them are new. Until 28 Dec 2026 Home said "Review 15 words
 * that are due and 5 new words"; 7 of 12 simulated readers chose this. `more`: once some were practised that day, since
 * the same sentence as before was taken for the same words again.
 */
export function practiseLabel(items: readonly string[], more = false): string {
  return `Practise ${itemsText(items, more)}`;
}
