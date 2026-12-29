/**
 * What HiLight puts on top of a dictionary's answer before a reader sees it: its own definitions of the commonest
 * grammar words first (grammar-senses.ts), then a word's usual sense where the dictionary lists another first
 * (usual-senses.ts), then for English the definitions in simple words (simple-english.ts). Before
 * all of these, HiLight's own texts in an entry kept from an earlier look-up are given as they read today
 * (reworded-definitions.ts). Never stored: the cache keeps the dictionary's answer, so that a better file reaches every
 * word.
 */
import type { Definition, DictionaryEntry } from '../types';
import { allCapitals } from './casing';
import { grammarSensesSettled, loadGrammarSenses, withGrammarSenses } from './grammar-senses';
import { loadWordClasses } from '../text/english-word-class';
import { rewordedSettled, withRewordedTexts } from './reworded-definitions';
import { loadSimpleEnglish, simpleEnglishSettled, withSimpleEnglish, wordsOfEntry } from './simple-english';
import { loadPartSenses, withPartSensesRead } from './korean-parts';
import { loadUsualSenses, usualSensesSettled, withUsualSenses } from './usual-senses';
import { readableEntry } from './wiktionary';
import { primaryLanguage } from '../text/word-key';
import { wellKnownName } from './well-known-names';

/** Reads what the layers need for the word. Asked for beside the lookup, so that neither waits for the other. */
export async function loadLayers(language: string, word: string): Promise<void> {
  await Promise.all([loadGrammarSenses(language), loadUsualSenses(language), loadSimpleEnglish(language, [word]), loadWordClasses(language), loadPartSenses(language)]);
}

/** Reads what the layers need for the entry's other words: its dictionary form, known only once the entry is. */
export function loadLayersOfEntry(language: string, word: string, entry: DictionaryEntry): Promise<void> {
  return loadSimpleEnglish(language, wordsOfEntry(word, entry));
}

/** Whether everything the layers need for the entry is read, or cannot be. */
export function layersSettled(language: string, word: string, entry: DictionaryEntry): boolean {
  return grammarSensesSettled(language) && usualSensesSettled(language) && rewordedSettled(language) && simpleEnglishSettled(language, wordsOfEntry(word, entry));
}

/** Whether the entry is of a name, found by its capital letter: the month May, Swedish Tom. */
const isOfAName = (word: string, entry: DictionaryEntry): boolean =>
  entry.word !== word && entry.word.toLowerCase() === word && entry.definitions[0]?.partOfSpeech === 'Proper noun';

/** Whether a definition is HiLight's own, of a name. */
const isOwnName = (sense: Definition): boolean => sense.ownSense === true && sense.partOfSpeech === 'Proper noun';

/**
 * The entry of a name with HiLight's own definitions of the name before those of the word its letters spell: Swedish Tom
 * was "empty". In English the word's are left out: the month May is not may "might".
 */
function withSensesOfAName(language: string, word: string, entry: DictionaryEntry): DictionaryEntry {
  if (primaryLanguage(language) === 'en') return entry;
  const { definitions } = withGrammarSenses(language, word, entry);
  return { ...entry, definitions: [...definitions.filter(isOwnName), ...definitions.filter((sense) => !isOwnName(sense))] };
}

/**
 * The entry of a well-known name with HiLight's own definition of it first, before the words its page also has (Texas "the
 * topmost cabin deck on a steamboat") and in the place of any other line of its own for the name, kept from an earlier look-up. Without those of the word in small letters: Jane is not jane "a silver coin".
 */
function withWellKnownName(language: string, word: string, entry: DictionaryEntry): DictionaryEntry {
  const name = wellKnownName(language, entry.word);
  if (!name) return entry;
  const ofAnotherWord = entry.lemmaDefinitions?.filter((sense) => (sense.of ?? entry.lemma)?.toLowerCase() !== word);
  return { ...entry, definitions: [name, ...entry.definitions.filter((sense) => !isOwnName(sense))], ...(ofAnotherWord && { lemmaDefinitions: ofAnotherWord }) };
}

const isShortForm = (word: string): boolean => [...word].length > 1 && allCapitals(word);

/** The dictionary's answer as the reader sees it. `ownDictionary`: from a dictionary the reader chose, which gets no simple definitions. */
export function withLayers(language: string, word: string, entry: DictionaryEntry, ownDictionary: boolean): DictionaryEntry {
  // A short form in capitals is another word than the one its letters spell: Spanish SE "south-east" is not se "himself".
  const readable = readableEntry(withRewordedTexts(language, entry));
  const explained = (isOfAName(word, entry) ? withSensesOfAName : withGrammarSenses)(language, word, readable);
  const usual = isShortForm(entry.word) ? readable : withUsualSenses(language, word, explained);
  return ownDictionary ? usual : withWellKnownName(language, word, withSimpleEnglish(language, isShortForm(entry.word) ? entry.word : word, usual));
}

/**
 * A compound's parts, each with its usual sense first, as when the part stands alone: German Fachbuch was "compartment +
 * book" where Fach alone says "subject". Right before and after, of the compounds this changes (24 Dec 2026): German 85 of
 * 93 better; Norwegian 2 and 4 of 6; Danish 3 and 3 of 4; Dutch 3 and 5 of 5; Swedish 0 and 1 of 1; Finnish 0 and 4 of 5.
 * A Korean or Japanese part has the sense it has at its place in a long word (korean-parts.ts), here so that Practice, Sort and
 * the Vocabulary list say what the word panel says: 총투표 was "gun + vote" there, "total, general + vote" in the panel.
 */
export function partsWithUsualSenses(language: string, parts: readonly DictionaryEntry[]): DictionaryEntry[] {
  return withPartSensesRead(language, parts.map((part) => withUsualSenses(language, part.word, part)));
}
