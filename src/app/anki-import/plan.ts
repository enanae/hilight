/**
 * What an import from Anki will do, before it is done: which words the cards teach, the level each gets, and what is
 * left out.
 *
 * - A word that has a level in HiLight keeps it. Words being learned here that Anki counts as known are offered apart
 *   (`knownInAnki`), and become Known only when the reader asks.
 * - With the reader's study history in the file, the level follows Anki: Known from KNOWN_FROM_DAYS days between two
 *   showings, the first level the reader learns at below that, and a card never studied is left out unless asked for.
 *   Without a history, the reader gives one level to all.
 * - A word on several cards gets the level of the one known best.
 * - A card that HiLight made names its word or phrase itself, and brings back the level it was exported with, the
 *   note and the text on it (own-cards.ts).
 */
import { KNOWN_TAG, ownCard, type OwnCard } from '../../anki/own-card';
import type { AnkiNote } from '../../anki/read-package';
import { wordOnCard } from '../../anki/word-on-card';
import { browserYield } from '../../browser-turns';
import { KNOWN, UNKNOWN, type Level } from '../../types';
import { vocabulary } from '../../vocab/vocabulary';
import { namesOf } from '../../vocab/word-count';
import { isLearning, nextLevelOnPath } from '../level-order';
import { inLanguage, type CardGroup, type LevelsFrom } from './file';
import { createOwnCards, type FromOwnCards } from './own-cards';

/** Anki calls a card mature from here on. */
export const KNOWN_FROM_DAYS = 21;

/** The level of a word that is still being learned: Learning, or the reader's own first level; Known where they have none between. */
export const learningLevel = (): Level => nextLevelOnPath(UNKNOWN);

/** Why a card gives no word: several words on it, none, never studied, in another language, or studied too little for the only level the reader has. */
export type LeftOut = 'several' | 'none' | 'notStudied' | 'otherLanguage' | 'notKnownYet';

export interface WordAtLevel {
  shown: string;
  level: Level;
}

export interface ImportPlan extends FromOwnCards {
  words: Map<string, WordAtLevel>;
  /** The words that have a level here, which they keep. */
  already: Map<string, WordAtLevel>;
  /** Of those, the words being learned here that Anki counts as known. */
  knownInAnki: Map<string, WordAtLevel>;
  /** Words the reader ignores in HiLight, which stay so. */
  ignored: Set<string>;
  leftOut: Record<LeftOut, string[]>;
  /** The share of the words that the language has, 0..1: a low one means the wrong line of the card. */
  inLanguage: number;
}

export interface ImportChoices {
  /** The level for every word; null to follow the reader's study history. */
  levelForAll: Level | null;
  /** Whether cards the reader never studied are imported too, at the level of a word still being learned. */
  notStudied: boolean;
}

/** How many cards are read before the browser gets a turn. */
const SLICE = 400;

export async function planImport(language: string, groups: readonly CardGroup[], levelsFrom: LevelsFrom, choices: ImportChoices): Promise<ImportPlan> {
  const planner = createPlanner(language, levelsFrom, choices);
  let read = 0;
  for (const { notes, field, fields } of groups) {
    if (field === null) continue;
    for (const note of notes) {
      if (++read % SLICE === 0) await browserYield();
      const own = ownCard(note.guid);
      if (own) planner.addOwn(own, note, fields);
      else planner.addOther(note, note.fields[field] ?? '');
    }
  }
  return planner.plan();
}

function createPlanner(language: string, levelsFrom: LevelsFrom, { levelForAll, notStudied }: ImportChoices) {
  const isWord = inLanguage(language);
  const names = namesOf(language);
  const learning = learningLevel();
  const ownCards = createOwnCards(language);
  const words = new Map<string, WordAtLevel>();
  const already = new Map<string, WordAtLevel>();
  const knownInAnki = new Map<string, WordAtLevel>();
  const ignored = new Set<string>();
  const leftOut: ImportPlan['leftOut'] = { several: [], none: [], notStudied: [], otherLanguage: [], notKnownYet: [] };
  let found = 0;
  let foundInLanguage = 0;

  const isKnownInAnki = (note: AnkiNote) => note.days >= KNOWN_FROM_DAYS;
  const isKnown = (note: AnkiNote) => isKnownInAnki(note) || note.tags.includes(KNOWN_TAG);
  const levelOf = (note: AnkiNote): Level => levelForAll ?? (isKnown(note) ? KNOWN : learning);

  /** Returns whether the word is one to import. */
  function addWord(word: string, shown: string, note: AnkiNote): boolean {
    const key = vocabulary.levelWord(language, word);
    if (names?.has(key)) {
      ignored.add(shown);
      return false;
    }
    const here = vocabulary.level(language, word);
    if (here !== UNKNOWN) {
      already.set(key, { shown, level: here });
      if (isLearning(here) && isKnownInAnki(note)) knownInAnki.set(key, { shown, level: here });
      return false;
    }
    const level = levelOf(note);
    // No level between Unknown and Known: a word Anki still shows often is not called Known.
    if (levelForAll === null && level === KNOWN && !isKnown(note)) {
      leftOut.notKnownYet.push(shown);
      return false;
    }
    if (words.get(key)?.level !== KNOWN) words.set(key, { level, shown });
    return true;
  }

  return {
    /** A card HiLight made: marked by the reader once, so it is imported whether studied in Anki or not. */
    addOwn(own: OwnCard, note: AnkiNote, fields: readonly string[]): void {
      if (own.language !== language) return void leftOut.otherLanguage.push(own.id);
      found++;
      foundInLanguage++;
      const isNew = own.kind === 'word' && addWord(own.id, own.id, note);
      ownCards.add(own, note, fields, levelOf(note), isNew);
    },
    addOther(note: AnkiNote, html: string): void {
      const card = wordOnCard(html, language, isWord);
      if (card.kind === 'none') return void leftOut.none.push('');
      if (card.kind !== 'word') return void leftOut.several.push(card.shown);
      found++;
      if (card.inDictionary) foundInLanguage++;
      if (levelsFrom === 'anki' && !note.studied && !notStudied) return void leftOut.notStudied.push(card.shown);
      addWord(card.word, card.shown, note);
    },
    plan: (): ImportPlan => ({ words, already, knownInAnki, ignored, leftOut, inLanguage: found === 0 ? 1 : foundInLanguage / found, ...ownCards.found() }),
  };
}

/** Whether there is anything to import. `raise`: with the words that Anki counts as known. */
export const importsNothing = ({ words, knownInAnki, phrases, notes }: ImportPlan, raise: boolean): boolean => words.size + phrases.size + notes.size === 0 && !(raise && knownInAnki.size > 0);
