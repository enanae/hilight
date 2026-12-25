/** An Anki file as the import shows it: its cards by deck and kind, with the field that seems to hold the word. */
import { ownCard } from '../../anki/own-card';
import { readAnkiFile } from '../../anki/read-aside';
import type { AnkiNote, AnkiPackage } from '../../anki/read-package';
import { guessWordField, scoreFields } from '../../anki/word-field';
import type { InDictionary } from '../../anki/word-on-card';
import { formTable, tableAnswer } from '../../forms/registry';
import { notes } from '../../notes/notes';
import { phraseStore } from '../../phrases/store';
import { loadGrammarLists } from '../../text/grammar-lists';
import { loadWordList } from '../../text/splitting-lists';
import { vocabulary } from '../../vocab/vocabulary';
import { offerFormTable } from '../form-tables';

/** One deck's cards of one kind. */
export interface CardGroup {
  deck: string;
  kind: number;
  notes: AnkiNote[];
  /** The names of the cards' fields. */
  fields: string[];
  /** The field that holds the word; null when none was found. */
  field: number | null;
  /** The share of its cards tried that give a word of the language, 0..1. */
  share: number;
}

/** What in the file says how well the reader knows the cards: their study history in Anki, or the levels HiLight exported with its own cards. */
export type LevelsFrom = 'anki' | 'hilight' | 'nothing';

export interface AnkiFile {
  name: string;
  groups: CardGroup[];
  levelsFrom: LevelsFrom;
}

/** Read the file, and what it takes to find the words on its cards as a book's are found. */
export async function openAnkiFile(file: File, language: string): Promise<AnkiFile> {
  const [collection] = await Promise.all([readAnkiFile(file), offerFormTable(language), loadWordList(language), loadGrammarLists(language), vocabulary.load(language), phraseStore.load(language), notes.load(language)]);
  return { name: file.name, groups: groupsOf(collection, language), levelsFrom: levelsFrom(collection.notes) };
}

function levelsFrom(cards: readonly AnkiNote[]): LevelsFrom {
  if (cards.length > 0 && cards.every(({ guid }) => ownCard(guid))) return 'hilight';
  return cards.some(({ studied }) => studied) ? 'anki' : 'nothing';
}

/** The decks, the largest first. */
function groupsOf({ kinds, notes: cards }: AnkiPackage, language: string): CardGroup[] {
  const groups = new Map<string, CardGroup>();
  for (const card of cards) {
    const key = `${card.deck}\n${card.kind}`;
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { deck: card.deck, kind: card.kind, notes: [], field: null, share: 0, fields: kinds.get(card.kind)?.fields ?? [] }));
    group.notes.push(card);
  }
  for (const group of groups.values()) Object.assign(group, wordFieldOf(group, language));
  return [...groups.values()].sort((a, b) => b.notes.length - a.notes.length);
}

function wordFieldOf({ notes: cards, fields }: CardGroup, language: string): Pick<CardGroup, 'field' | 'share'> {
  // HiLight's own cards name their word themselves: which field shows it does not matter.
  if (cards.some(({ guid }) => ownCard(guid)?.language === language)) return { field: Math.max(0, fields.indexOf('Word')), share: 1 };
  return guessWordField(scoreFields(fields.length, cards, language, inLanguage(language))) ?? { field: null, share: 0 };
}

/** Under this share, beside a deck above it, a deck is probably of another language that shares some words. */
const OF_THE_LANGUAGE = 0.6;

/** The decks to leave out unless the reader ticks them: of a whole Anki collection, those that look like another language. */
export function decksOfOthers(groups: readonly CardGroup[]): ReadonlySet<string> {
  const likely = new Set(groups.filter(({ share }) => share >= OF_THE_LANGUAGE).map(({ deck }) => deck));
  return new Set(likely.size === 0 ? [] : groups.map(({ deck }) => deck).filter((deck) => !likely.has(deck)));
}

/** Whether a word is one of the language, as far as this device knows: its table of forms has it. Without a table, any word is. */
export const inLanguage = (language: string): InDictionary => (word) => formTable(language) === null || tableAnswer(language, word.toLowerCase()) !== null;
